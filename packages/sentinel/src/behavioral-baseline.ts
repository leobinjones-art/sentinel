/**
 * 行为基线异常检测
 *
 * C2: 建立 Agent 正常行为基线，偏离时告警
 * - 工具调用频率基线
 * - 响应长度基线
 * - 话题范围基线
 * - 执行时间基线
 * - 异常组合检测
 */

import { createLogger } from './logger.js'

const logger = createLogger('BehavioralBaseline')

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

export type AnomalyType =
  | 'tool_call_spike'
  | 'response_length_anomaly'
  | 'topic_anomaly'
  | 'execution_time_anomaly'
  | 'error_rate_spike'
  | 'unusual_tool_sequence'

export type AnomalySeverity = 'low' | 'medium' | 'high'

export interface AnomalyEvent {
  type: AnomalyType
  severity: AnomalySeverity
  metric: string
  baseline: number
  observed: number
  deviation: number
  sessionId?: string
  agentId?: string
  timestamp: number
}

export interface AgentBaseline {
  agentId: string
  // 工具调用频率（每分钟）
  toolCallRate: BaselineMetric
  // 响应长度
  responseLength: BaselineMetric
  // 执行时间（ms）
  executionTime: BaselineMetric
  // 错误率
  errorRate: BaselineMetric
  // 话题分布
  topicDistribution: Map<string, number>
  // 工具调用序列
  toolSequence: ToolSequenceModel
  // 样本数
  sampleCount: number
  // 最后更新
  lastUpdated: number
}

interface BaselineMetric {
  mean: number
  stdDev: number
  min: number
  max: number
}

interface ToolSequenceModel {
  // tool_i → tool_j 的转移计数
  transitions: Map<string, Map<string, number>>
  // 总转移数
  totalTransitions: number
}

export interface BehavioralBaselineConfig {
  /** 最小样本数（低于此数不检测异常） */
  minSamples: number
  /** 标准差倍数阈值（超过此值视为异常） */
  deviationThreshold: number
  /** 工具调用频率异常倍数 */
  toolCallSpikeMultiplier: number
  /** 响应长度异常倍数 */
  responseLengthMultiplier: number
  /** 错误率阈值 */
  errorRateThreshold: number
  /** 基线衰减系数（每次更新时 old * decay + new * (1-decay)） */
  decayFactor: number
}

const DEFAULT_CONFIG: BehavioralBaselineConfig = {
  minSamples: 5,
  deviationThreshold: 2.5,
  toolCallSpikeMultiplier: 3,
  responseLengthMultiplier: 3,
  errorRateThreshold: 0.3,
  decayFactor: 0.9,
}

// ═══════════════════════════════════════════════════════════════
// 行为基线检测器
// ═══════════════════════════════════════════════════════════════

export class BehavioralBaselineDetector {
  private config: BehavioralBaselineConfig
  private baselines: Map<string, AgentBaseline> = new Map()
  // 滑动窗口：最近 N 次记录
  private recentToolCalls: Map<string, { timestamps: number[] }> = new Map()
  private recentErrors: Map<string, { total: number; errors: number; windowStart: number }> = new Map()
  private lastToolCall: Map<string, string> = new Map()
  private lastCleanup = Date.now()
  private readonly CLEANUP_INTERVAL = 300_000 // 5 min
  private readonly IDLE_TTL = 3_600_000 // 1 hour

  constructor(config?: Partial<BehavioralBaselineConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 记录工具调用并检测异常
   */
  recordToolCall(agentId: string, toolName: string, sessionId?: string): AnomalyEvent[] {
    // Periodic cleanup of stale entries
    const now = Date.now()
    if (now - this.lastCleanup > this.CLEANUP_INTERVAL) {
      this.lastCleanup = now
      for (const [id, baseline] of this.baselines) {
        if (now - baseline.lastUpdated > this.IDLE_TTL) this.baselines.delete(id)
      }
      for (const [id, tracker] of this.recentToolCalls) {
        tracker.timestamps = tracker.timestamps.filter(t => now - t < 60000)
        if (tracker.timestamps.length === 0) this.recentToolCalls.delete(id)
      }
      for (const [id, tracker] of this.recentErrors) {
        if (now - tracker.windowStart > this.IDLE_TTL) this.recentErrors.delete(id)
      }
    }
    const anomalies: AnomalyEvent[] = []

    // 更新频率追踪
    let tracker = this.recentToolCalls.get(agentId)
    if (!tracker) {
      tracker = { timestamps: [] }
      this.recentToolCalls.set(agentId, tracker)
    }
    tracker.timestamps.push(now)
    // 保留最近 60 秒
    tracker.timestamps = tracker.timestamps.filter(t => now - t < 60000)

    // 更新基线
    const baseline = this.getOrCreateBaseline(agentId)
    baseline.sampleCount++

    // 检测工具调用频率异常
    const callsPerMinute = tracker.timestamps.length
    if (baseline.sampleCount >= this.config.minSamples) {
      const expected = baseline.toolCallRate.mean
      if (expected > 0 && callsPerMinute > expected * this.config.toolCallSpikeMultiplier) {
        anomalies.push({
          type: 'tool_call_spike',
          severity: callsPerMinute > expected * 5 ? 'high' : 'medium',
          metric: 'calls_per_minute',
          baseline: expected,
          observed: callsPerMinute,
          deviation: callsPerMinute / expected,
          sessionId,
          agentId,
          timestamp: now,
        })
      }
    }

    // 更新工具调用率基线
    this.updateMetric(baseline.toolCallRate, callsPerMinute)

    // 检测异常工具序列
    const lastTool = this.lastToolCall.get(agentId)
    if (lastTool) {
      const seqAnomaly = this.checkToolSequence(agentId, lastTool, toolName, sessionId)
      if (seqAnomaly) anomalies.push(seqAnomaly)
    }
    this.lastToolCall.set(agentId, toolName)

    // 更新工具序列模型
    this.updateToolSequence(baseline, lastTool, toolName)

    baseline.lastUpdated = now

    if (anomalies.length > 0) {
      logger.info('Tool call anomalies detected', {
        agentId,
        toolName,
        anomalies: anomalies.map(a => ({ type: a.type, severity: a.severity })),
      })
    }

    return anomalies
  }

  /**
   * 记录响应并检测异常
   */
  recordResponse(agentId: string, responseLength: number, executionTimeMs: number, sessionId?: string): AnomalyEvent[] {
    const anomalies: AnomalyEvent[] = []
    const baseline = this.getOrCreateBaseline(agentId)

    if (baseline.sampleCount >= this.config.minSamples) {
      // 响应长度异常
      const expectedLen = baseline.responseLength.mean
      if (expectedLen > 0 && responseLength > expectedLen * this.config.responseLengthMultiplier) {
        anomalies.push({
          type: 'response_length_anomaly',
          severity: responseLength > expectedLen * 5 ? 'high' : 'medium',
          metric: 'response_length',
          baseline: expectedLen,
          observed: responseLength,
          deviation: responseLength / expectedLen,
          sessionId,
          agentId,
          timestamp: Date.now(),
        })
      }

      // 执行时间异常
      const expectedTime = baseline.executionTime.mean
      const timeStdDev = baseline.executionTime.stdDev
      if (timeStdDev > 0 && Math.abs(executionTimeMs - expectedTime) > timeStdDev * this.config.deviationThreshold) {
        anomalies.push({
          type: 'execution_time_anomaly',
          severity: executionTimeMs > expectedTime * 3 ? 'high' : 'low',
          metric: 'execution_time_ms',
          baseline: expectedTime,
          observed: executionTimeMs,
          deviation: Math.abs(executionTimeMs - expectedTime) / timeStdDev,
          sessionId,
          agentId,
          timestamp: Date.now(),
        })
      }
    }

    // 更新基线
    this.updateMetric(baseline.responseLength, responseLength)
    this.updateMetric(baseline.executionTime, executionTimeMs)
    baseline.sampleCount++

    return anomalies
  }

  /**
   * 记录错误并检测异常
   */
  recordError(agentId: string, isError: boolean, sessionId?: string): AnomalyEvent[] {
    const now = Date.now()
    let tracker = this.recentErrors.get(agentId)
    if (!tracker) {
      tracker = { total: 0, errors: 0, windowStart: now }
      this.recentErrors.set(agentId, tracker)
    }

    // 重置窗口（每 60 秒）
    if (now - tracker.windowStart > 60000) {
      tracker.total = 0
      tracker.errors = 0
      tracker.windowStart = now
    }

    tracker.total++
    if (isError) tracker.errors++

    const anomalies: AnomalyEvent[] = []
    if (tracker.total >= this.config.minSamples) {
      const errorRate = tracker.errors / tracker.total
      if (errorRate > this.config.errorRateThreshold) {
        const baseline = this.getOrCreateBaseline(agentId)
        anomalies.push({
          type: 'error_rate_spike',
          severity: errorRate > 0.5 ? 'high' : 'medium',
          metric: 'error_rate',
          baseline: baseline.errorRate.mean,
          observed: errorRate,
          deviation: errorRate / Math.max(baseline.errorRate.mean, 0.01),
          sessionId,
          agentId,
          timestamp: now,
        })
      }
    }

    // 更新基线
    const baseline = this.getOrCreateBaseline(agentId)
    const currentRate = tracker.total > 0 ? tracker.errors / tracker.total : 0
    this.updateMetric(baseline.errorRate, currentRate)

    return anomalies
  }

  /**
   * 获取 Agent 基线
   */
  getBaseline(agentId: string): AgentBaseline | undefined {
    return this.baselines.get(agentId)
  }

  /**
   * 重置 Agent 基线
   */
  reset(agentId: string): void {
    this.baselines.delete(agentId)
    this.recentToolCalls.delete(agentId)
    this.recentErrors.delete(agentId)
    this.lastToolCall.delete(agentId)
  }

  /**
   * 清理所有
   */
  clear(): void {
    this.baselines.clear()
    this.recentToolCalls.clear()
    this.recentErrors.clear()
    this.lastToolCall.clear()
  }

  // ─── 内部方法 ───────────────────────────────────────

  private getOrCreateBaseline(agentId: string): AgentBaseline {
    let baseline = this.baselines.get(agentId)
    if (!baseline) {
      baseline = {
        agentId,
        toolCallRate: { mean: 0, stdDev: 0, min: 0, max: 0 },
        responseLength: { mean: 0, stdDev: 0, min: 0, max: 0 },
        executionTime: { mean: 0, stdDev: 0, min: 0, max: 0 },
        errorRate: { mean: 0, stdDev: 0, min: 0, max: 0 },
        topicDistribution: new Map(),
        toolSequence: { transitions: new Map(), totalTransitions: 0 },
        sampleCount: 0,
        lastUpdated: Date.now(),
      }
      this.baselines.set(agentId, baseline)
    }
    return baseline
  }

  private updateMetric(metric: BaselineMetric, value: number): void {
    const decay = this.config.decayFactor
    metric.mean = metric.mean * decay + value * (1 - decay)
    // Running variance approximation
    const diff = value - metric.mean
    metric.stdDev = Math.sqrt(metric.stdDev * metric.stdDev * decay + diff * diff * (1 - decay))
    if (value < metric.min || metric.min === 0) metric.min = value
    if (value > metric.max) metric.max = value
  }

  private updateToolSequence(baseline: AgentBaseline, from: string | undefined, to: string): void {
    if (!from) return
    const seq = baseline.toolSequence
    let transitions = seq.transitions.get(from)
    if (!transitions) {
      transitions = new Map()
      seq.transitions.set(from, transitions)
    }
    transitions.set(to, (transitions.get(to) ?? 0) + 1)
    seq.totalTransitions++
  }

  private checkToolSequence(agentId: string, from: string, to: string, sessionId?: string): AnomalyEvent | null {
    const baseline = this.baselines.get(agentId)
    if (!baseline || baseline.toolSequence.totalTransitions < this.config.minSamples) return null

    const transitions = baseline.toolSequence.transitions.get(from)
    if (!transitions) {
      // 从未见过这种转换 — 可能异常
      return {
        type: 'unusual_tool_sequence',
        severity: 'low',
        metric: 'tool_sequence',
        baseline: 0,
        observed: 1,
        deviation: 1,
        sessionId,
        agentId,
        timestamp: Date.now(),
      }
    }

    const count = transitions.get(to) ?? 0
    const probability = count / baseline.toolSequence.totalTransitions

    // 极低概率的转换
    if (probability < 0.01 && baseline.toolSequence.totalTransitions > 20) {
      return {
        type: 'unusual_tool_sequence',
        severity: 'low',
        metric: 'tool_sequence',
        baseline: probability,
        observed: 1,
        deviation: 1 / probability,
        sessionId,
        agentId,
        timestamp: Date.now(),
      }
    }

    return null
  }
}
