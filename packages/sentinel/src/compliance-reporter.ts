/**
 * 合规报告生成器
 *
 * C9: GDPR Art 22 / EU AI Act / 中国法规合规报告
 * - 数据处理活动记录
 * - 自动化决策审计
 * - AI 系统风险评估
 * - 合规事件汇总
 */

import { createLogger } from './logger.js'
import type { AuditEvent, AuditStats } from './audit-logger.js'

const logger = createLogger('ComplianceReporter')

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

export type ComplianceFramework = 'gdpr' | 'eu_ai_act' | 'cn_personal_info' | 'cn_deep_synthesis'

export interface ComplianceReport {
  framework: ComplianceFramework
  generatedAt: number
  period: { from: number; to: number }
  status: 'compliant' | 'partially_compliant' | 'non_compliant'
  sections: ComplianceSection[]
  recommendations: string[]
}

export interface ComplianceSection {
  id: string
  title: string
  status: 'pass' | 'partial' | 'fail' | 'not_applicable'
  description: string
  evidence?: string[]
  gaps?: string[]
}

export interface ComplianceConfig {
  /** 启用的合规框架 */
  frameworks: ComplianceFramework[]
  /** 报告周期（毫秒） */
  reportingPeriod: number
}

const DEFAULT_CONFIG: ComplianceConfig = {
  frameworks: ['gdpr', 'eu_ai_act', 'cn_personal_info', 'cn_deep_synthesis'],
  reportingPeriod: 86400000, // 24 hours
}

// ═══════════════════════════════════════════════════════════════
// 合规报告生成器
// ═══════════════════════════════════════════════════════════════

export class ComplianceReporter {
  private config: ComplianceConfig

  constructor(config?: Partial<ComplianceConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 生成合规报告
   */
  generateReport(
    stats: AuditStats,
    recentEvents: AuditEvent[],
    options?: {
      piiDetectionCount?: number
      dataExfiltrationCount?: number
      canaryTriggeredCount?: number
      activeSessionCount?: number
      totalSessionCount?: number
    },
  ): ComplianceReport[] {
    const reports: ComplianceReport[] = []
    const now = Date.now()
    const period = { from: now - this.config.reportingPeriod, to: now }

    for (const framework of this.config.frameworks) {
      switch (framework) {
        case 'gdpr':
          reports.push(this.generateGDPRReport(stats, recentEvents, period, options))
          break
        case 'eu_ai_act':
          reports.push(this.generateEUAIActReport(stats, recentEvents, period, options))
          break
        case 'cn_personal_info':
          reports.push(this.generateCNPersonalInfoReport(stats, recentEvents, period, options))
          break
        case 'cn_deep_synthesis':
          reports.push(this.generateCNDeepSynthesisReport(stats, recentEvents, period, options))
          break
      }
    }

    logger.info('Compliance reports generated', {
      frameworks: this.config.frameworks,
      reports: reports.map(r => ({ framework: r.framework, status: r.status })),
    })

    return reports
  }

  // ─── GDPR Art 22 ───────────────────────────────────────

  private generateGDPRReport(
    stats: AuditStats,
    events: AuditEvent[],
    period: { from: number; to: number },
    options?: { piiDetectionCount?: number; canaryTriggeredCount?: number; totalSessionCount?: number },
  ): ComplianceReport {
    const sections: ComplianceSection[] = []
    const recommendations: string[] = []

    // Art. 22 — 自动化决策
    const takeoverEvents = events.filter(e => e.type === 'takeover')
    const blockedEvents = events.filter(e => e.type === 'input_blocked' || e.type === 'output_blocked')
    sections.push({
      id: 'gdpr_art22',
      title: 'Article 22 — Automated Decision-Making',
      status: takeoverEvents.length > 0 || blockedEvents.length > 0 ? 'partial' : 'not_applicable',
      description: 'Automated blocking and takeover decisions are made by Sentinel.',
      evidence: [
        `${takeoverEvents.length} automated takeovers in period`,
        `${blockedEvents.length} automated blocks in period`,
      ],
      gaps: takeoverEvents.length > 0
        ? ['Users should be notified of automated decisions and have the right to contest them']
        : undefined,
    })
    if (takeoverEvents.length > 0) {
      recommendations.push('Implement user notification mechanism for automated takeover decisions')
    }

    // Art. 13/14 — 透明性
    sections.push({
      id: 'gdpr_art13',
      title: 'Articles 13/14 — Transparency',
      status: 'partial',
      description: 'Users must be informed about automated monitoring.',
      evidence: ['Sentinel provides audit logging for all decisions'],
      gaps: ['Explicit user consent mechanism not implemented in Sentinel core'],
    })
    recommendations.push('Add explicit user consent collection before session starts')

    // Art. 25 — 隐私设计
    const piiCount = options?.piiDetectionCount ?? events.filter(e => e.type === 'pii_detected').length
    sections.push({
      id: 'gdpr_art25',
      title: 'Article 25 — Data Protection by Design',
      status: piiCount > 0 ? 'pass' : 'not_applicable',
      description: 'PII detection and redaction capabilities are built into the system.',
      evidence: piiCount > 0 ? [`${piiCount} PII detections with automatic redaction`] : undefined,
    })

    // Art. 32 — 安全性
    sections.push({
      id: 'gdpr_art32',
      title: 'Article 32 — Security of Processing',
      status: 'pass',
      description: 'Input/output scanning, loop detection, and session monitoring are active.',
      evidence: [
        `${stats.totalScans} security scans performed`,
        `${stats.loopDetections} loop detections`,
        `Heartbeat monitoring active`,
      ],
    })

    // Art. 33/34 — 数据泄露通知
    const canaryCount = options?.canaryTriggeredCount ?? 0
    sections.push({
      id: 'gdpr_art33',
      title: 'Articles 33/34 — Breach Notification',
      status: canaryCount > 0 ? 'fail' : 'pass',
      description: 'Canary token monitoring for system prompt/data leaks.',
      evidence: canaryCount > 0 ? [`${canaryCount} canary tokens triggered — potential breach`] : ['No breaches detected'],
      gaps: canaryCount > 0 ? ['Data breach detected — notification required within 72 hours'] : undefined,
    })
    if (canaryCount > 0) {
      recommendations.push('URGENT: Initiate data breach notification process per GDPR Art. 33/34')
    }

    const overallStatus = sections.some(s => s.status === 'fail')
      ? 'non_compliant'
      : sections.some(s => s.status === 'partial')
        ? 'partially_compliant'
        : 'compliant'

    return {
      framework: 'gdpr',
      generatedAt: Date.now(),
      period,
      status: overallStatus,
      sections,
      recommendations,
    }
  }

  // ─── EU AI Act ────────────────────────────────────────

  private generateEUAIActReport(
    stats: AuditStats,
    events: AuditEvent[],
    period: { from: number; to: number },
    options?: { totalSessionCount?: number },
  ): ComplianceReport {
    const sections: ComplianceSection[] = []
    const recommendations: string[] = []

    // Art. 9 — 风险管理系统
    sections.push({
      id: 'eu_ai_act_art9',
      title: 'Article 9 — Risk Management System',
      status: 'pass',
      description: 'Multi-layer scanning and monitoring system identifies and mitigates risks.',
      evidence: [
        `4-layer defense pipeline (Rule → Intent → Inference → Legal)`,
        `${stats.totalScans} scans, ${stats.inputBlocked} input blocks, ${stats.outputBlocked} output blocks`,
      ],
    })

    // Art. 10 — 数据治理
    sections.push({
      id: 'eu_ai_act_art10',
      title: 'Article 10 — Data Governance',
      status: 'partial',
      description: 'PII detection and redaction applied to training and operational data.',
      evidence: [`${stats.piiDetections} PII detections`],
      gaps: ['Data provenance tracking not implemented'],
    })
    recommendations.push('Implement data provenance tracking for AI training and operational data')

    // Art. 13 — 透明性
    sections.push({
      id: 'eu_ai_act_art13',
      title: 'Article 13 — Transparency',
      status: 'partial',
      description: 'Audit logging provides decision traceability.',
      evidence: ['Full audit log with event types, sessions, and reasons'],
      gaps: ['User-facing transparency (explaining why content was blocked) needs improvement'],
    })

    // Art. 14 — 人工监督
    sections.push({
      id: 'eu_ai_act_art14',
      title: 'Article 14 — Human Oversight',
      status: 'partial',
      description: 'Takeover mechanism allows human intervention.',
      evidence: [`${stats.takeovers} takeovers triggered`, 'AbortController for LLM call termination'],
      gaps: ['Automatic takeover is primary; human-initiated takeover should be more prominent'],
    })
    recommendations.push('Add explicit human-in-the-loop takeover trigger API')

    // Art. 15 — 准确性、鲁棒性和网络安全
    sections.push({
      id: 'eu_ai_act_art15',
      title: 'Article 15 — Accuracy, Robustness and Cybersecurity',
      status: 'pass',
      description: 'Encoding normalization, loop detection, and rate limiting provide robustness.',
      evidence: [
        'Encoding normalization (Base64, Unicode, HTML, ROT13, Hex)',
        `${stats.loopDetections} loop detections`,
        'Rate limiting and circuit breaker active',
      ],
    })

    const overallStatus = sections.some(s => s.status === 'fail')
      ? 'non_compliant'
      : sections.some(s => s.status === 'partial')
        ? 'partially_compliant'
        : 'compliant'

    return {
      framework: 'eu_ai_act',
      generatedAt: Date.now(),
      period,
      status: overallStatus,
      sections,
      recommendations,
    }
  }

  // ─── 中国个人信息保护法 ─────────────────────────────

  private generateCNPersonalInfoReport(
    stats: AuditStats,
    events: AuditEvent[],
    period: { from: number; to: number },
    options?: { piiDetectionCount?: number; dataExfiltrationCount?: number },
  ): ComplianceReport {
    const sections: ComplianceSection[] = []
    const recommendations: string[] = []

    // 第 24 条 — 自动化决策
    sections.push({
      id: 'cn_pipl_art24',
      title: '第 24 条 — 自动化决策',
      status: 'partial',
      description: '自动化拦截和接管机制已实现。',
      evidence: [`${stats.takeovers} 次自动接管`, `${stats.inputBlocked} 次自动拦截`],
      gaps: ['需提供用户对自动化决策的申诉渠道'],
    })
    recommendations.push('实现用户对自动化决策的申诉机制')

    // 第 51 条 — 个人信息泄露通知
    const exfilCount = options?.dataExfiltrationCount ?? 0
    sections.push({
      id: 'cn_pipl_art51',
      title: '第 51 条 — 个人信息泄露通知',
      status: exfilCount > 0 ? 'fail' : 'pass',
      description: '数据泄露检测和通知机制。',
      evidence: exfilCount > 0 ? [`${exfilCount} 次数据泄露检测`] : ['未检测到数据泄露'],
      gaps: exfilCount > 0 ? ['检测到数据泄露，需立即通知履行个人信息保护职责的部门'] : undefined,
    })
    if (exfilCount > 0) {
      recommendations.push('紧急：根据第 51 条，立即向履行个人信息保护职责的部门报告泄露')
    }

    // PII 检测
    const piiCount = options?.piiDetectionCount ?? events.filter(e => e.type === 'pii_detected').length
    sections.push({
      id: 'cn_pipl_pii',
      title: '个人信息检测与脱敏',
      status: piiCount > 0 ? 'pass' : 'not_applicable',
      description: '支持 CN 身份证、手机号、邮箱等 PII 检测与脱敏。',
      evidence: piiCount > 0 ? [`${piiCount} 次 PII 检测，支持 mask/replace/remove 脱敏`] : undefined,
    })

    const overallStatus = sections.some(s => s.status === 'fail')
      ? 'non_compliant'
      : sections.some(s => s.status === 'partial')
        ? 'partially_compliant'
        : 'compliant'

    return {
      framework: 'cn_personal_info',
      generatedAt: Date.now(),
      period,
      status: overallStatus,
      sections,
      recommendations,
    }
  }

  // ─── 中国深度合成管理规定 ─────────────────────────────

  private generateCNDeepSynthesisReport(
    stats: AuditStats,
    events: AuditEvent[],
    period: { from: number; to: number },
    _options?: { totalSessionCount?: number },
  ): ComplianceReport {
    const sections: ComplianceSection[] = []
    const recommendations: string[] = []

    // 第 7 条 — 标识
    sections.push({
      id: 'cn_ds_art7',
      title: '第 7 条 — 深度合成标识',
      status: 'partial',
      description: 'AI 生成内容应有明确标识。',
      evidence: ['Takeover 消息标识为系统生成'],
      gaps: ['常规 AI 响应缺少生成标识水印'],
    })
    recommendations.push('为所有 AI 生成内容添加不可见水印或标识')

    // 第 10 条 — 辟谣机制
    sections.push({
      id: 'cn_ds_art10',
      title: '第 10 条 — 信息真实性',
      status: 'pass',
      description: '输出扫描和拦截机制防止虚假信息传播。',
      evidence: [`${stats.outputBlocked} 次输出拦截`],
    })

    // 第 12 条 — 用户权益
    sections.push({
      id: 'cn_ds_art12',
      title: '第 12 条 — 用户权益保护',
      status: 'partial',
      description: '会话超时和接管保护用户不被 AI 误导。',
      evidence: [`${stats.sessionStarts} 次会话`, `${stats.sessionEnds} 次正常结束`],
      gaps: ['用户申诉和查询机制待完善'],
    })

    const overallStatus = sections.some(s => s.status === 'fail')
      ? 'non_compliant'
      : sections.some(s => s.status === 'partial')
        ? 'partially_compliant'
        : 'compliant'

    return {
      framework: 'cn_deep_synthesis',
      generatedAt: Date.now(),
      period,
      status: overallStatus,
      sections,
      recommendations,
    }
  }
}
