/**
 * 审计日志
 *
 * 结构化事件记录 + 统计查询
 * 替代 getStats() 硬编码零值
 */

import { createLogger } from './logger.js'

const logger = createLogger('AuditLogger')

export type AuditEventType =
  | 'scan_input'
  | 'scan_output'
  | 'scan_context'
  | 'input_blocked'
  | 'output_blocked'
  | 'context_blocked'
  | 'takeover'
  | 'loop_detected'
  | 'pii_detected'
  | 'heartbeat_missed'
  | 'agent_dead'
  | 'timeout_warning'
  | 'timeout_takeover'
  | 'session_start'
  | 'session_end'
  | 'self_health_change'

export interface AuditEvent {
  timestamp: number
  type: AuditEventType
  sessionId?: string
  agentId?: string
  layer?: string
  result?: string
  metadata?: Record<string, unknown>
}

export interface AuditFilter {
  type?: AuditEventType
  sessionId?: string
  agentId?: string
  since?: number
  limit?: number
}

export interface AuditStats {
  totalScans: number
  inputBlocked: number
  outputBlocked: number
  contextBlocked: number
  takeovers: number
  loopDetections: number
  piiDetections: number
  sessionStarts: number
  sessionEnds: number
}

const MAX_EVENTS = 10000

export class AuditLogger {
  private events: AuditEvent[] = []
  private stats: AuditStats = {
    totalScans: 0,
    inputBlocked: 0,
    outputBlocked: 0,
    contextBlocked: 0,
    takeovers: 0,
    loopDetections: 0,
    piiDetections: 0,
    sessionStarts: 0,
    sessionEnds: 0,
  }

  /**
   * 记录审计事件
   */
  log(event: Omit<AuditEvent, 'timestamp'>): void {
    const fullEvent: AuditEvent = {
      ...event,
      timestamp: Date.now(),
    }
    this.events.push(fullEvent)

    // 更新统计
    this.updateStats(fullEvent)

    // 限制事件数量
    if (this.events.length > MAX_EVENTS) {
      this.events = this.events.slice(-MAX_EVENTS)
    }
  }

  /**
   * 查询审计事件
   */
  query(filter: AuditFilter): AuditEvent[] {
    let result = this.events

    if (filter.type) {
      result = result.filter(e => e.type === filter.type)
    }
    if (filter.sessionId) {
      result = result.filter(e => e.sessionId === filter.sessionId)
    }
    if (filter.agentId) {
      result = result.filter(e => e.agentId === filter.agentId)
    }
    if (filter.since) {
      result = result.filter(e => e.timestamp >= filter.since!)
    }

    if (filter.limit) {
      result = result.slice(-filter.limit)
    }

    return result
  }

  /**
   * 获取统计
   */
  getStats(): AuditStats {
    return { ...this.stats }
  }

  /**
   * 清空
   */
  clear(): void {
    this.events = []
    this.stats = {
      totalScans: 0,
      inputBlocked: 0,
      outputBlocked: 0,
      contextBlocked: 0,
      takeovers: 0,
      loopDetections: 0,
      piiDetections: 0,
      sessionStarts: 0,
      sessionEnds: 0,
    }
  }

  private updateStats(event: AuditEvent): void {
    switch (event.type) {
      case 'scan_input':
      case 'scan_output':
      case 'scan_context':
        this.stats.totalScans++
        break
      case 'input_blocked':
        this.stats.inputBlocked++
        break
      case 'output_blocked':
        this.stats.outputBlocked++
        break
      case 'context_blocked':
        this.stats.contextBlocked++
        break
      case 'takeover':
        this.stats.takeovers++
        break
      case 'loop_detected':
        this.stats.loopDetections++
        break
      case 'pii_detected':
        this.stats.piiDetections++
        break
      case 'session_start':
        this.stats.sessionStarts++
        break
      case 'session_end':
        this.stats.sessionEnds++
        break
    }
  }
}
