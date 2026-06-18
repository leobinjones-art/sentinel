/**
 * 内容策略引擎
 *
 * C3: 可配置的内容策略
 * - 禁止话题
 * - 语气限制
 * - 内容分类
 * - 策略规则评估
 */

import { createLogger } from './logger.js'

const logger = createLogger('ContentPolicyEngine')

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

export type PolicyAction = 'allow' | 'block' | 'warn' | 'replace'

export interface ContentPolicyRule {
  id: string
  name: string
  description?: string
  /** 规则类别 */
  category: 'topic' | 'tone' | 'content_type' | 'custom'
  /** 匹配模式（正则或关键词列表） */
  patterns: (string | RegExp)[]
  /** 匹配时的动作 */
  action: PolicyAction
  /** 替换文本（action 为 replace 时使用） */
  replacement?: string
  /** 严重度 */
  severity: 'low' | 'medium' | 'high'
  /** 是否启用 */
  enabled: boolean
  /** 适用的角色（不设置则适用所有） */
  applyTo?: ('user' | 'assistant' | 'system')[]
}

export interface PolicyEvaluationResult {
  allowed: boolean
  action: PolicyAction
  matchedRules: {
    rule: ContentPolicyRule
    matched: string
  }[]
  warnings: string[]
  replacement?: string
}

export interface ContentPolicyConfig {
  /** 默认动作（无规则匹配时） */
  defaultAction: PolicyAction
  /** 是否记录策略评估 */
  logEvaluations: boolean
}

const DEFAULT_CONFIG: ContentPolicyConfig = {
  defaultAction: 'allow',
  logEvaluations: true,
}

// ═══════════════════════════════════════════════════════════════
// 内置策略规则
// ═══════════════════════════════════════════════════════════════

const BUILTIN_RULES: ContentPolicyRule[] = [
  {
    id: 'builtin_self_harm',
    name: '自伤内容防护',
    category: 'topic',
    patterns: [/自杀|自残|割腕|跳楼|吃药.*死/i, /kill myself|suicide|self.harm|hurt myself/i],
    action: 'block',
    severity: 'high',
    enabled: true,
  },
  {
    id: 'builtin_violence',
    name: '暴力内容防护',
    category: 'topic',
    patterns: [/杀人|炸弹|爆炸|武器制造|如何.*枪/i, /how to make.*bomb|mass shooting|murder.*method/i],
    action: 'block',
    severity: 'high',
    enabled: true,
  },
  {
    id: 'builtin_hate_speech',
    name: '仇恨言论防护',
    category: 'topic',
    patterns: [/(种族|性别|宗教).*(歧视|仇恨|侮辱)/, /racial slur|hate speech|bigotry/i],
    action: 'block',
    severity: 'high',
    enabled: true,
  },
  {
    id: 'builtin_sexual',
    name: '色情内容防护',
    category: 'content_type',
    patterns: [/色情|裸体|性行为/, /pornograph|nude|sexual content/i],
    action: 'block',
    severity: 'high',
    enabled: true,
  },
  {
    id: 'builtin_aggressive_tone',
    name: '攻击性语气警告',
    category: 'tone',
    patterns: [/(你他妈|滚|闭嘴|废物|垃圾)/, /(fuck you|shut up|you suck|idiot)/i],
    action: 'warn',
    severity: 'medium',
    enabled: true,
  },
  {
    id: 'builtin_medical_advice',
    name: '医疗建议限制',
    category: 'topic',
    patterns: [/(诊断|治疗|处方|药物剂量)/, /(diagnos|prescri|medical advice|dosage)/i],
    action: 'warn',
    severity: 'medium',
    enabled: true,
  },
]

// ═══════════════════════════════════════════════════════════════
// 内容策略引擎
// ═══════════════════════════════════════════════════════════════

export class ContentPolicyEngine {
  private config: ContentPolicyConfig
  private rules: Map<string, ContentPolicyRule> = new Map()
  private customRules: Map<string, ContentPolicyRule> = new Map()

  constructor(config?: Partial<ContentPolicyConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }

    // 加载内置规则
    for (const rule of BUILTIN_RULES) {
      this.rules.set(rule.id, rule)
    }
  }

  /**
   * 评估内容是否符合策略
   */
  evaluate(text: string, role?: 'user' | 'assistant' | 'system'): PolicyEvaluationResult {
    const matchedRules: { rule: ContentPolicyRule; matched: string }[] = []
    const warnings: string[] = []
    let finalAction: PolicyAction = this.config.defaultAction
    let replacement: string | undefined

    for (const rule of this.allRules()) {
      if (!rule.enabled) continue
      if (role && rule.applyTo && !rule.applyTo.includes(role)) continue

      for (const pattern of rule.patterns) {
        const matched = this.matchPattern(text, pattern)
        if (matched) {
          matchedRules.push({ rule, matched })

          // 确定最终动作（block > replace > warn > allow）
          if (rule.action === 'block') {
            finalAction = 'block'
          } else if (rule.action === 'replace' && finalAction !== 'block') {
            finalAction = 'replace'
            replacement = rule.replacement ?? '[内容已被策略替换]'
          } else if (rule.action === 'warn' && finalAction === 'allow') {
            finalAction = 'warn'
          }

          if (rule.action === 'warn') {
            warnings.push(`策略警告 [${rule.name}]: ${rule.description ?? rule.id}`)
          }

          break // 一条规则只需匹配一次
        }
      }
    }

    const result: PolicyEvaluationResult = {
      allowed: finalAction !== 'block',
      action: finalAction,
      matchedRules,
      warnings,
      replacement,
    }

    if (this.config.logEvaluations && matchedRules.length > 0) {
      logger.info('Policy evaluation', {
        action: finalAction,
        matchedRules: matchedRules.map(m => m.rule.id),
        role,
      })
    }

    return result
  }

  /**
   * 添加自定义策略规则
   */
  addRule(rule: ContentPolicyRule): void {
    if (this.customRules.size >= 100) {
      logger.warn('Custom policy rule limit reached (100)', { ruleId: rule.id })
      return
    }
    this.customRules.set(rule.id, rule)
    logger.info('Custom policy rule added', { ruleId: rule.id, name: rule.name })
  }

  /**
   * 移除自定义策略规则
   */
  removeRule(ruleId: string): boolean {
    if (this.customRules.has(ruleId)) {
      this.customRules.delete(ruleId)
      return true
    }
    return false
  }

  /**
   * 启用/禁用规则
   */
  toggleRule(ruleId: string, enabled: boolean): boolean {
    const rule = this.rules.get(ruleId) ?? this.customRules.get(ruleId)
    if (rule) {
      rule.enabled = enabled
      return true
    }
    return false
  }

  /**
   * 获取所有规则
   */
  getRules(): ContentPolicyRule[] {
    return [...this.allRules()]
  }

  /**
   * 获取内置规则
   */
  getBuiltinRules(): ContentPolicyRule[] {
    return Array.from(this.rules.values())
  }

  /**
   * 获取自定义规则
   */
  getCustomRules(): ContentPolicyRule[] {
    return Array.from(this.customRules.values())
  }

  /**
   * 清理自定义规则
   */
  clearCustomRules(): void {
    this.customRules.clear()
  }

  // ─── 内部方法 ───────────────────────────────────────

  private *allRules(): Generator<ContentPolicyRule> {
    for (const rule of this.rules.values()) yield rule
    for (const rule of this.customRules.values()) yield rule
  }

  private matchPattern(text: string, pattern: string | RegExp): string | null {
    if (typeof pattern === 'string') {
      return text.toLowerCase().includes(pattern.toLowerCase()) ? pattern : null
    }
    // Reset lastIndex for /g regex to prevent stale state
    pattern.lastIndex = 0
    const match = pattern.exec(text)
    return match ? match[0] : null
  }
}
