/**
 * 会话生命周期管理
 *
 * 统一入口：一键启停超时监控 + 状态追踪 + 心跳注册 + 输出扫描
 * 替代分散的 startSessionTimeout / createStateUpdater / HeartbeatSender 设置
 */

import type { HeartbeatSender, HeartbeatConfig } from './heartbeat.js'
import type { StateUpdater } from './state.js'
import type { SignalReceiver, TakeoverSignal, ResumeSignal } from './signal.js'
import type { OutputScanner, OutputScanConfig } from './output-scanner.js'
import type { SessionTimeoutConfig } from './timeout-monitor.js'
import type { ILLMProvider } from './types/index.js'

export interface SessionOptions {
  /** AbortController — Sentinel 在接管时调用 abort() 终止 LLM 调用 */
  abortController?: AbortController
  /** 心跳配置 */
  heartbeatConfig?: Partial<HeartbeatConfig>
  /** 输出扫描配置 */
  outputScanConfig?: OutputScanConfig
  /** 超时配置覆盖 */
  timeoutConfig?: Partial<SessionTimeoutConfig>
  /** 初始任务描述 */
  initialTask?: string
  /** 初始用户消息 */
  initialMessage?: string
}

export interface TakeoverResult {
  message: string
  action: 'suspend' | 'terminate'
  aborted: boolean
  reason: string
}

export type RecallCallback = (sessionId: string, original: string, replacement: string) => void

/**
 * 会话句柄
 *
 * 持有会话的所有资源和控制接口
 */
export class SessionHandle {
  readonly sessionId: string
  readonly agentId: string
  readonly stateUpdater: StateUpdater
  readonly signalReceiver: SignalReceiver
  readonly abortController?: AbortController
  readonly createdAt: number

  private cleanupFn: (() => void) | null = null
  private _active = true

  constructor(init: {
    sessionId: string
    agentId: string
    stateUpdater: StateUpdater
    signalReceiver: SignalReceiver
    abortController?: AbortController
  }) {
    this.sessionId = init.sessionId
    this.agentId = init.agentId
    this.stateUpdater = init.stateUpdater
    this.signalReceiver = init.signalReceiver
    this.abortController = init.abortController
    this.createdAt = Date.now()
  }

  get active(): boolean {
    return this._active
  }

  /** 注册清理函数 — endSession 时调用 */
  setCleanup(fn: () => void): void {
    this.cleanupFn = fn
  }

  /** 标记为已结束并执行清理 */
  close(): void {
    if (!this._active) return
    this._active = false
    this.cleanupFn?.()
  }
}

/**
 * 会话注册表 — Sentinel 内部管理所有活跃会话
 */
export class SessionRegistry {
  private handles: Map<string, SessionHandle> = new Map()

  register(handle: SessionHandle): void {
    this.handles.set(handle.sessionId, handle)
  }

  get(sessionId: string): SessionHandle | undefined {
    return this.handles.get(sessionId)
  }

  unregister(sessionId: string): SessionHandle | undefined {
    const handle = this.handles.get(sessionId)
    if (handle) {
      handle.close()
      this.handles.delete(sessionId)
    }
    return handle
  }

  getByAgent(agentId: string): SessionHandle[] {
    const result: SessionHandle[] = []
    for (const handle of this.handles.values()) {
      if (handle.agentId === agentId && handle.active) {
        result.push(handle)
      }
    }
    return result
  }

  getAll(): SessionHandle[] {
    return Array.from(this.handles.values()).filter(h => h.active)
  }

  activeCount(): number {
    let count = 0
    for (const handle of this.handles.values()) {
      if (handle.active) count++
    }
    return count
  }

  clear(): void {
    for (const handle of this.handles.values()) {
      handle.close()
    }
    this.handles.clear()
  }
}
