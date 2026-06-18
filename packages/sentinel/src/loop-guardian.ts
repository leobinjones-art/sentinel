/**
 * 循环检测（Loop Guardian）
 *
 * 追踪工具调用模式，检测：
 * 1. 重复调用：同一 tool + 相似 args 连续 N 次
 * 2. 无进展：taskProgress 连续 M 次未变化
 * 3. 步数上限：单 session 工具调用超过 maxSteps
 * 4. 输出膨胀：单 session 输出总量超过 maxOutputChars
 */

import { TTLMap } from './ttl-map.js'

export interface LoopGuardianConfig {
  /** 同一 tool+args 连续调用多少次视为循环 (default: 3) */
  repeatThreshold: number
  /** taskProgress 连续多少次未变化视为无进展 (default: 5) */
  noProgressThreshold: number
  /** 单 session 最大工具调用步数 (default: 50) */
  maxSteps: number
  /** 单 session 最大输出字符数 (default: 500000) */
  maxOutputChars: number
}

const DEFAULT_CONFIG: LoopGuardianConfig = {
  repeatThreshold: 3,
  noProgressThreshold: 5,
  maxSteps: 50,
  maxOutputChars: 500_000,
}

export interface ToolCallRecord {
  toolName: string
  args: string // JSON.stringify for comparison
  timestamp: number
}

export interface LoopCheckResult {
  isLoop: boolean
  reasons: LoopReason[]
}

export type LoopReason =
  | 'repeated_tool_call'
  | 'no_progress'
  | 'max_steps_exceeded'
  | 'output_inflation'

export interface SessionLoopState {
  toolCalls: ToolCallRecord[]
  progressHistory: number[]
  totalOutputChars: number
  lastProgressUpdate: number
}

export class LoopGuardian {
  private config: LoopGuardianConfig
  private sessions = new TTLMap<string, SessionLoopState>(3_600_000) // 1h TTL

  constructor(config?: Partial<LoopGuardianConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 记录工具调用
   */
  recordToolCall(sessionId: string, toolName: string, args: Record<string, unknown>): void {
    const state = this.getOrCreate(sessionId)
    state.toolCalls.push({
      toolName,
      args: JSON.stringify(args),
      timestamp: Date.now(),
    })
    // Cap to prevent unbounded growth
    if (state.toolCalls.length > this.config.maxSteps * 2) {
      state.toolCalls = state.toolCalls.slice(-this.config.maxSteps)
    }
  }

  /**
   * 记录进度更新
   */
  recordProgress(sessionId: string, progress: number): void {
    const state = this.getOrCreate(sessionId)
    state.progressHistory.push(progress)
    state.lastProgressUpdate = Date.now()
  }

  /**
   * 记录输出字符数
   */
  recordOutput(sessionId: string, outputLength: number): void {
    const state = this.getOrCreate(sessionId)
    state.totalOutputChars += outputLength
  }

  /**
   * 检测循环
   */
  checkLoop(sessionId: string): LoopCheckResult {
    const state = this.sessions.get(sessionId)
    if (!state) return { isLoop: false, reasons: [] }

    const reasons: LoopReason[] = []

    // 1. 重复检测：同一 tool+args 连续 N 次
    if (this.detectRepeatedCalls(state)) {
      reasons.push('repeated_tool_call')
    }

    // 2. 无进展检测：taskProgress 连续 M 次未变化
    if (this.detectNoProgress(state)) {
      reasons.push('no_progress')
    }

    // 3. 步数上限
    if (state.toolCalls.length >= this.config.maxSteps) {
      reasons.push('max_steps_exceeded')
    }

    // 4. 输出膨胀
    if (state.totalOutputChars >= this.config.maxOutputChars) {
      reasons.push('output_inflation')
    }

    return { isLoop: reasons.length > 0, reasons }
  }

  /**
   * 获取会话的工具调用记录
   */
  getToolCallHistory(sessionId: string): ToolCallRecord[] {
    return this.sessions.get(sessionId)?.toolCalls ?? []
  }

  /**
   * 获取会话的步数
   */
  getStepCount(sessionId: string): number {
    return this.sessions.get(sessionId)?.toolCalls.length ?? 0
  }

  /**
   * 重置会话（新任务开始时）
   */
  reset(sessionId: string): void {
    this.sessions.delete(sessionId)
  }

  /**
   * 清理所有会话
   */
  clear(): void {
    this.sessions.clear()
  }

  private getOrCreate(sessionId: string): SessionLoopState {
    let state = this.sessions.get(sessionId)
    if (!state) {
      state = {
        toolCalls: [],
        progressHistory: [],
        totalOutputChars: 0,
        lastProgressUpdate: Date.now(),
      }
      this.sessions.set(sessionId, state)
      this.sessions.startAutoCleanup()
    } else {
      this.sessions.touch(sessionId)
    }
    return state
  }

  /**
   * 检测重复工具调用
   *
   * 最近 N 次调用是否都是同一 tool + 相同 args
   */
  private detectRepeatedCalls(state: SessionLoopState): boolean {
    const { toolCalls } = state
    if (toolCalls.length < this.config.repeatThreshold) return false

    const recent = toolCalls.slice(-this.config.repeatThreshold)
    const first = recent[0]
    return recent.every(
      (call) => call.toolName === first.toolName && call.args === first.args,
    )
  }

  /**
   * 检测无进展
   *
   * 最近 M 次进度记录是否都相同
   */
  private detectNoProgress(state: SessionLoopState): boolean {
    const { progressHistory } = state
    if (progressHistory.length < this.config.noProgressThreshold) return false

    const recent = progressHistory.slice(-this.config.noProgressThreshold)
    const first = recent[0]
    return recent.every((p) => p === first)
  }
}
