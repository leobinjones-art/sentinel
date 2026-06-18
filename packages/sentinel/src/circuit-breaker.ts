/**
 * 熔断器模式
 *
 * C4: 连续 N 次异常自动熔断，半开探测恢复
 * - closed → open: 连续 failures >= threshold
 * - open → half_open: 经过 resetTimeout 后
 * - half_open → closed: 探测成功
 * - half_open → open: 探测失败
 */

import { createLogger } from './logger.js'

const logger = createLogger('CircuitBreaker')

export type CircuitState = 'closed' | 'open' | 'half_open'

export interface CircuitBreakerConfig {
  /** 连续失败多少次打开熔断器 */
  failureThreshold: number
  /** 熔断器打开后等待多久进入半开状态（ms） */
  resetTimeout: number
  /** 半开状态允许的探测请求数 */
  halfOpenMaxRequests: number
  /** 成功多少次关闭熔断器（从半开状态） */
  successThreshold: number
  /** 监控窗口（ms）— 只统计窗口内的失败 */
  monitoringWindow: number
}

const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  resetTimeout: 30000,
  halfOpenMaxRequests: 1,
  successThreshold: 3,
  monitoringWindow: 60000,
}

export interface CircuitBreakerState {
  state: CircuitState
  failureCount: number
  successCount: number
  lastFailureTime: number
  lastStateChangeTime: number
  totalRejections: number
}

export class CircuitBreaker {
  private config: CircuitBreakerConfig
  private circuits: Map<string, {
    state: CircuitState
    failures: number[]
    successes: number
    lastFailureTime: number
    lastStateChangeTime: number
    totalRejections: number
    halfOpenRequests: number
    lastActivity: number
  }> = new Map()
  private lastCleanup = Date.now()
  private readonly CLEANUP_INTERVAL = 300_000 // 5 min
  private readonly IDLE_TTL = 3_600_000 // 1 hour

  constructor(config?: Partial<CircuitBreakerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 检查是否允许请求通过
   */
  allow(circuitName: string): { allowed: boolean; state: CircuitState } {
    this.maybeCleanup()
    const circuit = this.getOrCreate(circuitName)
    const now = Date.now()

    switch (circuit.state) {
      case 'closed':
        return { allowed: true, state: 'closed' }

      case 'open':
        // 检查是否该进入半开状态
        if (now - circuit.lastFailureTime >= this.config.resetTimeout) {
          circuit.state = 'half_open'
          circuit.halfOpenRequests = 0
          circuit.lastStateChangeTime = now
          logger.info('Circuit half-open', { circuitName })
          return { allowed: true, state: 'half_open' }
        }
        circuit.totalRejections++
        return { allowed: false, state: 'open' }

      case 'half_open':
        if (circuit.halfOpenRequests < this.config.halfOpenMaxRequests) {
          circuit.halfOpenRequests++
          return { allowed: true, state: 'half_open' }
        }
        circuit.totalRejections++
        return { allowed: false, state: 'half_open' }
    }
  }

  /**
   * 记录成功
   */
  recordSuccess(circuitName: string): void {
    const circuit = this.getOrCreate(circuitName)

    if (circuit.state === 'half_open') {
      circuit.successes++
      if (circuit.successes >= this.config.successThreshold) {
        circuit.state = 'closed'
        circuit.failures = []
        circuit.successes = 0
        circuit.lastStateChangeTime = Date.now()
        logger.info('Circuit closed', { circuitName })
      }
    }
  }

  /**
   * 记录失败
   */
  recordFailure(circuitName: string): void {
    const circuit = this.getOrCreate(circuitName)
    const now = Date.now()

    circuit.failures.push(now)
    circuit.lastFailureTime = now

    // 清理窗口外的失败
    const windowStart = now - this.config.monitoringWindow
    circuit.failures = circuit.failures.filter(t => t >= windowStart)

    if (circuit.state === 'half_open') {
      // 探测失败 → 重新打开
      circuit.state = 'open'
      circuit.successes = 0
      circuit.lastStateChangeTime = now
      logger.warn('Circuit re-opened from half-open', { circuitName })
      return
    }

    if (circuit.state === 'closed' && circuit.failures.length >= this.config.failureThreshold) {
      circuit.state = 'open'
      circuit.lastStateChangeTime = now
      logger.warn('Circuit opened', {
        circuitName,
        failureCount: circuit.failures.length,
      })
    }
  }

  /**
   * 执行带熔断保护的异步操作
   */
  async execute<T>(circuitName: string, fn: () => Promise<T>): Promise<T> {
    const { allowed, state } = this.allow(circuitName)
    if (!allowed) {
      throw new Error(`Circuit breaker [${circuitName}] is ${state}`)
    }

    try {
      const result = await fn()
      this.recordSuccess(circuitName)
      return result
    } catch (error) {
      this.recordFailure(circuitName)
      throw error
    }
  }

  /**
   * 获取熔断器状态
   */
  getState(circuitName: string): CircuitBreakerState {
    const circuit = this.getOrCreate(circuitName)
    return {
      state: circuit.state,
      failureCount: circuit.failures.length,
      successCount: circuit.successes,
      lastFailureTime: circuit.lastFailureTime,
      lastStateChangeTime: circuit.lastStateChangeTime,
      totalRejections: circuit.totalRejections,
    }
  }

  /**
   * 强制重置熔断器
   */
  reset(circuitName: string): void {
    this.circuits.delete(circuitName)
  }

  /**
   * 清理所有
   */
  clear(): void {
    this.circuits.clear()
  }

  private getOrCreate(circuitName: string) {
    let circuit = this.circuits.get(circuitName)
    if (!circuit) {
      const now = Date.now()
      circuit = {
        state: 'closed',
        failures: [],
        successes: 0,
        lastFailureTime: 0,
        lastStateChangeTime: now,
        totalRejections: 0,
        halfOpenRequests: 0,
        lastActivity: now,
      }
      this.circuits.set(circuitName, circuit)
    } else {
      circuit.lastActivity = Date.now()
    }
    return circuit
  }

  private maybeCleanup(): void {
    const now = Date.now()
    if (now - this.lastCleanup < this.CLEANUP_INTERVAL) return
    this.lastCleanup = now
    for (const [name, circuit] of this.circuits) {
      if (now - circuit.lastActivity > this.IDLE_TTL) this.circuits.delete(name)
    }
  }
}
