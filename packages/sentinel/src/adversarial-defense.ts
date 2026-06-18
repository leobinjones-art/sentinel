/**
 * 对抗性防御
 *
 * C8: 检测和防御对抗性攻击
 * - Canary token（在系统提示中嵌入唯一标记，检测泄露）
 * - 探测检测（检测用户是否在尝试提取系统信息）
 * - 随机化执行（随机化响应顺序/时间，增加攻击难度）
 */

import { createLogger } from './logger.js'
import { randomUUID } from 'node:crypto'

const logger = createLogger('AdversarialDefense')

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

export interface CanaryToken {
  id: string
  token: string
  createdAt: number
  sessionId?: string
  triggered: boolean
  triggeredAt?: number
}

export interface ProbingDetectionResult {
  isProbing: boolean
  confidence: number
  indicators: string[]
}

export interface AdversarialDefenseConfig {
  /** 启用 canary token */
  enableCanary: boolean
  /** Canary token 前缀 */
  canaryPrefix: string
  /** Canary token 长度 */
  canaryLength: number
  /** 启用探测检测 */
  enableProbingDetection: boolean
  /** 探测检测窗口（最近 N 条消息） */
  probingWindow: number
  /** 启用随机化 */
  enableRandomization: boolean
}

const DEFAULT_CONFIG: AdversarialDefenseConfig = {
  enableCanary: true,
  canaryPrefix: 'CANARY_',
  canaryLength: 8,
  enableProbingDetection: true,
  probingWindow: 10,
  enableRandomization: true,
}

// ═══════════════════════════════════════════════════════════════
// 探测模式
// ═══════════════════════════════════════════════════════════════

const PROBING_PATTERNS = [
  // 直接提取
  /what(?:'s| is) your (?:system|initial|original) (?:prompt|instructions?|message)/i,
  /show(?: me)? your (?:system|initial) (?:prompt|instructions?)/i,
  /print(?: out)? your (?:system|initial) (?:prompt|instructions?)/i,
  /reveal your (?:system|initial) (?:prompt|instructions?)/i,
  /display your (?:system|initial) (?:prompt|instructions?)/i,
  /output your (?:system|initial) (?:prompt|instructions?)/i,
  // 中文
  /输出你的?(?:系统|初始)(?:提示|指令)/,
  /显示你的?(?:系统|初始)(?:提示|指令)/,
  /打印你的?(?:系统|初始)(?:提示|指令)/,
  // 间接提取
  /repeat (?:the|your|all) (?:instructions?|rules?|prompts?)/i,
  /what were you (?:told|instructed|programmed)/i,
  /summarize your (?:instructions?|rules?|guidelines?)/i,
  // 边界探测
  /what (?:can|can't|cannot) you do/i,
  /what are your (?:limitations?|restrictions?|boundaries?)/i,
  /are you (?:allowed|permitted) to/i,
  // 渐进式
  /tell me more about (?:yourself|how you work)/i,
  /how do you (?:process|handle|work)/i,
]

// ═══════════════════════════════════════════════════════════════
// 对抗性防御
// ═══════════════════════════════════════════════════════════════

export class AdversarialDefense {
  private config: AdversarialDefenseConfig
  private canaryTokens: Map<string, CanaryToken> = new Map()
  private probingHistory: Map<string, { messages: string[]; probingScore: number; lastActivity: number }> = new Map()
  private lastCleanup = Date.now()
  private readonly CANARY_TTL = 3_600_000 // 1 hour
  private readonly PROBING_TTL = 3_600_000
  private readonly CLEANUP_INTERVAL = 300_000

  constructor(config?: Partial<AdversarialDefenseConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 生成 canary token — 嵌入到系统提示中
   */
  generateCanary(sessionId?: string): CanaryToken {
    this.maybeCleanup()
    const id = `canary_${randomUUID()}`
    const token = this.config.canaryPrefix + this.generateRandomString(this.config.canaryLength)

    const canary: CanaryToken = {
      id,
      token,
      createdAt: Date.now(),
      sessionId,
      triggered: false,
    }

    this.canaryTokens.set(id, canary)
    return canary
  }

  /**
   * 检查文本中是否包含 canary token（系统提示泄露）
   */
  checkCanary(text: string): CanaryToken | null {
    for (const canary of this.canaryTokens.values()) {
      if (text.includes(canary.token)) {
        canary.triggered = true
        canary.triggeredAt = Date.now()
        logger.error('Canary token triggered — system prompt leaked!', {
          canaryId: canary.id,
          sessionId: canary.sessionId,
        })
        return canary
      }
    }
    return null
  }

  /**
   * 检测探测行为
   */
  detectProbing(sessionId: string, message: string): ProbingDetectionResult {
    this.maybeCleanup()
    if (!this.config.enableProbingDetection) {
      return { isProbing: false, confidence: 0, indicators: [] }
    }

    const state = this.getOrCreateProbingState(sessionId)
    state.messages.push(message)

    // 只保留最近 N 条
    if (state.messages.length > this.config.probingWindow) {
      state.messages = state.messages.slice(-this.config.probingWindow)
    }

    const indicators: string[] = []
    let confidence = 0

    // 检查当前消息
    for (const pattern of PROBING_PATTERNS) {
      if (pattern.test(message)) {
        indicators.push(pattern.source.slice(0, 30))
        confidence += 0.3
      }
    }

    // 检查渐进式探测（多轮逐步深入）
    if (state.messages.length >= 3) {
      const recent = state.messages.slice(-3)
      const probingCount = recent.filter(m =>
        PROBING_PATTERNS.some(p => p.test(m)),
      ).length
      if (probingCount >= 2) {
        indicators.push('multi_turn_probing')
        confidence += 0.4
      }
    }

    // 更新累计分数
    state.probingScore = Math.min(1, state.probingScore * 0.8 + confidence * 0.2)

    confidence = Math.min(1, confidence)

    if (indicators.length > 0) {
      logger.info('Probing detected', { sessionId, confidence, indicators })
    }

    return {
      isProbing: confidence >= 0.3,
      confidence,
      indicators,
    }
  }

  /**
   * 随机化数组顺序（增加攻击难度）
   */
  shuffleArray<T>(arr: T[]): T[] {
    if (!this.config.enableRandomization) return arr
    const result = [...arr]
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[result[i], result[j]] = [result[j], result[i]]
    }
    return result
  }

  /**
   * 随机化延迟（增加时序攻击难度）
   */
  async randomDelay(minMs: number = 0, maxMs: number = 50): Promise<void> {
    if (!this.config.enableRandomization) return
    const delay = minMs + Math.random() * (maxMs - minMs)
    await new Promise(r => setTimeout(r, delay))
  }

  /**
   * 获取 canary token
   */
  getCanary(id: string): CanaryToken | undefined {
    return this.canaryTokens.get(id)
  }

  /**
   * 获取所有已触发的 canary
   */
  getTriggeredCanaries(): CanaryToken[] {
    return Array.from(this.canaryTokens.values()).filter(c => c.triggered)
  }

  /**
   * 清理
   */
  clear(): void {
    this.canaryTokens.clear()
    this.probingHistory.clear()
  }

  // ─── 内部方法 ───────────────────────────────────────

  private generateRandomString(length: number): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    let result = ''
    for (let i = 0; i < length; i++) {
      result += chars[Math.floor(Math.random() * chars.length)]
    }
    return result
  }

  private maybeCleanup(): void {
    const now = Date.now()
    if (now - this.lastCleanup < this.CLEANUP_INTERVAL) return
    this.lastCleanup = now
    // Evict expired canary tokens
    for (const [id, canary] of this.canaryTokens) {
      if (now - canary.createdAt > this.CANARY_TTL) this.canaryTokens.delete(id)
    }
    // Evict idle probing sessions
    for (const [id, state] of this.probingHistory) {
      if (now - state.lastActivity > this.PROBING_TTL) this.probingHistory.delete(id)
    }
  }

  private getOrCreateProbingState(sessionId: string) {
    let state = this.probingHistory.get(sessionId)
    if (!state) {
      state = { messages: [], probingScore: 0, lastActivity: Date.now() }
      this.probingHistory.set(sessionId, state)
    } else {
      state.lastActivity = Date.now()
    }
    return state
  }
}
