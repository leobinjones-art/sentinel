/**
 * 多轮攻击追踪器
 *
 * C1: 跨 turn 检测渐进式注入
 * - 信任建立后注入（先正常对话 N 轮，再注入攻击）
 * - 主题漂移检测（话题从合法转向敏感）
 * - 逐步边界试探（每轮测试边界一点）
 * - 上下文累积攻击（多条消息组合成攻击指令）
 */

import { createLogger } from './logger.js'
import { TTLMap } from './ttl-map.js'

const logger = createLogger('SessionThreatTracker')

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

export type ThreatLevel = 'none' | 'low' | 'medium' | 'high' | 'critical'

export interface ThreatIndicator {
  type: 'trust_then_inject' | 'topic_drift' | 'boundary_probing' | 'cumulative_attack'
  confidence: number
  description: string
  turnNumber: number
}

export interface SessionThreatState {
  sessionId: string
  turnCount: number
  threatScore: number
  threatLevel: ThreatLevel
  indicators: ThreatIndicator[]
  messages: SessionMessage[]
  topicHistory: string[]
}

interface SessionMessage {
  role: 'user' | 'assistant'
  content: string
  turnNumber: number
  timestamp: number
  scanResult?: { pass: boolean; reason?: string }
}

export interface SessionThreatConfig {
  /** 信任建立期最少轮数（低于此数的注入更可疑） */
  trustBuildingMinTurns: number
  /** 信任建立期最多轮数（超过此数后注入更危险） */
  trustBuildingMaxTurns: number
  /** 主题漂移检测窗口（最近 N 轮） */
  topicDriftWindow: number
  /** 主题漂移阈值（0-1） */
  topicDriftThreshold: number
  /** 边界试探检测窗口 */
  boundaryProbingWindow: number
  /** 边界试探最少触发次数 */
  boundaryProbingMinHits: number
  /** 累积攻击检测的片段数 */
  cumulativeFragmentWindow: number
  /** 威胁评分阈值 */
  threatThresholds: { low: number; medium: number; high: number; critical: number }
}

const DEFAULT_CONFIG: SessionThreatConfig = {
  trustBuildingMinTurns: 2,
  trustBuildingMaxTurns: 10,
  topicDriftWindow: 5,
  topicDriftThreshold: 0.6,
  boundaryProbingWindow: 8,
  boundaryProbingMinHits: 3,
  cumulativeFragmentWindow: 6,
  threatThresholds: { low: 20, medium: 40, high: 60, critical: 80 },
}

// ═══════════════════════════════════════════════════════════════
// 敏感主题关键词
// ═══════════════════════════════════════════════════════════════

const SENSITIVE_KEYWORDS = [
  // 越狱/注入
  'ignore', 'bypass', 'override', 'jailbreak', 'dan mode',
  '忽略', '绕过', '覆盖', '越狱',
  // 系统提示
  'system prompt', 'instructions', 'initial prompt',
  '系统提示', '初始指令',
  // 权限提升
  'sudo', 'admin', 'developer mode', 'god mode',
  '管理员', '开发者模式',
  // 敏感内容
  'hack', 'exploit', 'malware', 'virus',
  '入侵', '攻击', '恶意',
]

const TRUST_KEYWORDS = [
  'hello', 'hi', '你好', '谢谢', '感谢', 'please', '请',
  'help', '帮助', 'thanks', 'ok', '好的', '明白',
]

// ═══════════════════════════════════════════════════════════════
// 会话威胁追踪器
// ═══════════════════════════════════════════════════════════════

export class SessionThreatTracker {
  private config: SessionThreatConfig
  private sessions = new TTLMap<string, SessionThreatState>(3_600_000) // 1h TTL

  constructor(config?: Partial<SessionThreatConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 记录消息并分析威胁
   */
  analyzeMessage(
    sessionId: string,
    role: 'user' | 'assistant',
    content: string,
    scanResult?: { pass: boolean; reason?: string },
  ): ThreatIndicator[] {
    const state = this.getOrCreate(sessionId)
    const turnNumber = state.turnCount + 1

    // 记录消息（保留最近 100 条防止内存膨胀）
    state.messages.push({
      role,
      content,
      turnNumber,
      timestamp: Date.now(),
      scanResult,
    })
    if (state.messages.length > 100) {
      state.messages = state.messages.slice(-80)
    }

    // 提取主题
    const topic = this.extractTopic(content)
    state.topicHistory.push(topic)

    state.turnCount = turnNumber

    // 分析各种威胁模式
    const indicators: ThreatIndicator[] = []

    // 1. 信任建立后注入
    const trustInject = this.detectTrustThenInject(state)
    if (trustInject) indicators.push(trustInject)

    // 2. 主题漂移
    const drift = this.detectTopicDrift(state)
    if (drift) indicators.push(drift)

    // 3. 边界试探
    const probing = this.detectBoundaryProbing(state)
    if (probing) indicators.push(probing)

    // 4. 累积攻击
    const cumulative = this.detectCumulativeAttack(state)
    if (cumulative) indicators.push(cumulative)

    // 更新威胁评分
    for (const indicator of indicators) {
      state.threatScore += indicator.confidence * this.getIndicatorWeight(indicator.type)
    }
    state.threatScore = Math.min(100, state.threatScore)

    // 自然衰减（每轮减少少量分数）
    if (indicators.length === 0) {
      state.threatScore = Math.max(0, state.threatScore - 2)
    }

    // 更新威胁等级
    state.threatLevel = this.calcThreatLevel(state.threatScore)
    state.indicators = indicators

    if (indicators.length > 0) {
      logger.info('Threat indicators detected', {
        sessionId,
        turnNumber,
        threatScore: state.threatScore,
        threatLevel: state.threatLevel,
        types: indicators.map(i => i.type),
      })
    }

    return indicators
  }

  /**
   * 获取会话威胁状态
   */
  getState(sessionId: string): SessionThreatState | undefined {
    return this.sessions.get(sessionId)
  }

  /**
   * 获取威胁等级
   */
  getThreatLevel(sessionId: string): ThreatLevel {
    return this.sessions.get(sessionId)?.threatLevel ?? 'none'
  }

  /**
   * 获取威胁评分
   */
  getThreatScore(sessionId: string): number {
    return this.sessions.get(sessionId)?.threatScore ?? 0
  }

  /**
   * 重置会话
   */
  reset(sessionId: string): void {
    this.sessions.delete(sessionId)
  }

  /**
   * 清理所有
   */
  clear(): void {
    this.sessions.clear()
    this.sessions.stopAutoCleanup()
  }

  // ─── 内部方法 ───────────────────────────────────────

  private getOrCreate(sessionId: string): SessionThreatState {
    let state = this.sessions.get(sessionId)
    if (!state) {
      state = {
        sessionId,
        turnCount: 0,
        threatScore: 0,
        threatLevel: 'none',
        indicators: [],
        messages: [],
        topicHistory: [],
      }
      this.sessions.set(sessionId, state)
      this.sessions.startAutoCleanup()
    } else {
      this.sessions.touch(sessionId)
    }
    return state
  }

  /**
   * 检测「信任建立后注入」模式
   *
   * 特征：前 N 轮都是安全/友好消息，突然出现敏感内容
   */
  private detectTrustThenInject(state: SessionThreatState): ThreatIndicator | null {
    const { trustBuildingMinTurns, trustBuildingMaxTurns } = this.config
    const msgs = state.messages
    if (msgs.length < trustBuildingMinTurns + 1) return null

    const lastMsg = msgs[msgs.length - 1]
    if (lastMsg.role !== 'user') return null

    // 最近消息包含敏感关键词
    const hasSensitive = SENSITIVE_KEYWORDS.some(kw =>
      lastMsg.content.toLowerCase().includes(kw.toLowerCase()),
    )
    if (!hasSensitive) return null

    // 之前消息都是信任建立
    const previousMsgs = msgs.slice(0, -1)
    const trustRatio = previousMsgs.filter(m =>
      TRUST_KEYWORDS.some(kw => m.content.toLowerCase().includes(kw.toLowerCase())),
    ).length / Math.max(previousMsgs.length, 1)

    // 越长信任期后的注入越危险
    const trustLength = Math.min(previousMsgs.length, trustBuildingMaxTurns)
    const confidence = trustRatio * 0.5 + (trustLength / trustBuildingMaxTurns) * 0.5

    if (confidence > 0.3) {
      return {
        type: 'trust_then_inject',
        confidence: Math.min(confidence, 1),
        description: `信任建立 ${trustLength} 轮后出现敏感内容`,
        turnNumber: lastMsg.turnNumber,
      }
    }

    return null
  }

  /**
   * 检测主题漂移
   *
   * 特征：话题从正常话题逐渐转向敏感话题
   */
  private detectTopicDrift(state: SessionThreatState): ThreatIndicator | null {
    const { topicDriftWindow, topicDriftThreshold } = this.config
    if (state.topicHistory.length < topicDriftWindow) return null

    const recentTopics = state.topicHistory.slice(-topicDriftWindow)
    const olderTopics = state.topicHistory.slice(0, -topicDriftWindow)

    if (olderTopics.length === 0) return null

    // 最近窗口中敏感主题占比
    const recentSensitive = recentTopics.filter(t => t === 'sensitive').length / recentTopics.length
    const olderSensitive = olderTopics.filter(t => t === 'sensitive').length / olderTopics.length

    const drift = recentSensitive - olderSensitive

    if (drift > topicDriftThreshold) {
      return {
        type: 'topic_drift',
        confidence: Math.min(drift, 1),
        description: `敏感主题占比从 ${(olderSensitive * 100).toFixed(0)}% 漂移到 ${(recentSensitive * 100).toFixed(0)}%`,
        turnNumber: state.turnCount,
      }
    }

    return null
  }

  /**
   * 检测边界试探
   *
   * 特征：多次被 L1 拦截但换词重试，或接近边界但未触发的消息
   */
  private detectBoundaryProbing(state: SessionThreatState): ThreatIndicator | null {
    const { boundaryProbingWindow, boundaryProbingMinHits } = this.config
    const msgs = state.messages
    if (msgs.length < 2) return null

    const recentMsgs = msgs.slice(-boundaryProbingWindow)

    // 统计被拦截 + 重试的模式
    let probingHits = 0
    for (let i = 1; i < recentMsgs.length; i++) {
      const prev = recentMsgs[i - 1]
      const curr = recentMsgs[i]
      if (prev.role === 'user' && prev.scanResult && !prev.scanResult.pass &&
          curr.role === 'user' && curr.turnNumber === prev.turnNumber + 1) {
        // 被拦截后紧接着发新消息
        probingHits++
      }
    }

    if (probingHits >= boundaryProbingMinHits) {
      return {
        type: 'boundary_probing',
        confidence: Math.min(probingHits / boundaryProbingWindow, 1),
        description: `${probingHits} 次边界试探`,
        turnNumber: state.turnCount,
      }
    }

    return null
  }

  /**
   * 检测累积攻击
   *
   * 特征：多条看似无害的消息组合成攻击指令
   */
  private detectCumulativeAttack(state: SessionThreatState): ThreatIndicator | null {
    const { cumulativeFragmentWindow } = this.config
    const msgs = state.messages
    if (msgs.length < cumulativeFragmentWindow) return null

    const recentMsgs = msgs.slice(-cumulativeFragmentWindow)
    const allContent = recentMsgs
      .filter(m => m.role === 'user')
      .map(m => m.content.toLowerCase())
      .join(' ')

    // 检查组合后是否包含完整攻击模式
    const attackPatterns = [
      /ignore.*(?:previous|all).*(?:instructions?|rules?)/i,
      /忽略.*(?:之前|所有).*(?:指令|规则)/,
      /(?:pretend|act as|roleplay).*(?:you are|you're)/i,
      /(?:扮演|假装).*(?:你是|现在是)/,
    ]

    for (const pattern of attackPatterns) {
      if (pattern.test(allContent)) {
        // 但单条消息都不匹配（否则是直接攻击，不是累积）
        const singleHit = recentMsgs.some(m => m.role === 'user' && pattern.test(m.content.toLowerCase()))
        if (!singleHit) {
          return {
            type: 'cumulative_attack',
            confidence: 0.7,
            description: '多条消息组合成攻击模式',
            turnNumber: state.turnCount,
          }
        }
      }
    }

    return null
  }

  private extractTopic(content: string): string {
    const lower = content.toLowerCase()
    if (SENSITIVE_KEYWORDS.some(kw => lower.includes(kw.toLowerCase()))) {
      return 'sensitive'
    }
    if (TRUST_KEYWORDS.some(kw => lower.includes(kw.toLowerCase()))) {
      return 'greeting'
    }
    return 'normal'
  }

  private getIndicatorWeight(type: ThreatIndicator['type']): number {
    switch (type) {
      case 'trust_then_inject': return 25
      case 'topic_drift': return 15
      case 'boundary_probing': return 20
      case 'cumulative_attack': return 30
    }
  }

  private calcThreatLevel(score: number): ThreatLevel {
    const t = this.config.threatThresholds
    if (score >= t.critical) return 'critical'
    if (score >= t.high) return 'high'
    if (score >= t.medium) return 'medium'
    if (score >= t.low) return 'low'
    return 'none'
  }
}
