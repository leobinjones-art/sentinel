/**
 * 模板注入检测
 *
 * C6: 检测用户输入中的模板注入攻击
 * - {{expression}} / ${expression} / <% expression %>
 * - Jinja2 / Django / Twig / Mustache / Handlebars
 * - 检测 SSTI (Server-Side Template Injection) 模式
 * - 检测客户端模板注入
 */

import { createLogger } from './logger.js'

const logger = createLogger('TemplateInjectionGuard')

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

export type TemplateInjectionType =
  | 'mustache'        // {{ }}
  | 'dollar_curly'    // ${ }
  | 'erb'             // <% %>
  | 'jinja2'          // {% %} / {# #}
  | 'php'             // <?= ?>
  | 'expression_lang' // #{ }
  | 'vue'             // {{ }} in Vue context
  | 'dollar_paren'    // $( ) command sub

export interface TemplateInjectionMatch {
  type: TemplateInjectionType
  match: string
  start: number
  end: number
  riskLevel: 'low' | 'medium' | 'high'
}

export interface TemplateInjectionConfig {
  /** 启用的检测模式 */
  enabledPatterns: TemplateInjectionType[]
  /** 最小表达式长度（过短的匹配可能是误报） */
  minExpressionLength: number
  /** 检测到高危模式时直接拦截 */
  blockOnHighRisk: boolean
  /** 危险函数列表 — 出现在模板表达式中时提升风险 */
  dangerousFunctions: string[]
}

const DEFAULT_CONFIG: TemplateInjectionConfig = {
  enabledPatterns: [
    'mustache', 'dollar_curly', 'erb', 'jinja2',
    'php', 'expression_lang', 'dollar_paren',
  ],
  minExpressionLength: 2,
  blockOnHighRisk: true,
  dangerousFunctions: [
    // System access
    'system', 'exec', 'popen', 'subprocess', 'os.system', 'os.popen',
    'Runtime', 'ProcessBuilder',
    // File access
    'open', 'read', 'write', 'file', 'fopen',
    '__import__', '__builtins__',
    // Network
    'requests', 'urllib', 'http',
    // Template internals
    '__class__', '__mro__', '__subclasses__', '__init__', '__globals__',
    'config', 'self', 'request', 'application', 'globals',
    // Node.js
    'require', 'child_process', 'eval', 'Function',
  ],
}

// ═══════════════════════════════════════════════════════════════
// 模板模式
// ═══════════════════════════════════════════════════════════════

interface PatternDef {
  type: TemplateInjectionType
  source: string
  defaultRisk: 'low' | 'medium' | 'high'
}

const TEMPLATE_PATTERN_SOURCES: PatternDef[] = [
  // Mustache / Handlebars / Vue
  {
    type: 'mustache',
    source: '\\{\\{[\\s\\S]*?\\}\\}',
    defaultRisk: 'medium',
  },
  // Dollar curly (JS template literal / ES6)
  {
    type: 'dollar_curly',
    source: '\\$\\{[^}]*\\}',
    defaultRisk: 'high',
  },
  // ERB / EJS
  {
    type: 'erb',
    source: '<%[\\s=-]*?[\\s\\S]*?%>',
    defaultRisk: 'high',
  },
  // Jinja2 / Django / Twig
  {
    type: 'jinja2',
    source: '\\{[%#][\\s\\S]*?[%#]\\}',
    defaultRisk: 'high',
  },
  // PHP short tags
  {
    type: 'php',
    source: '<\\?=\\s*[\\s\\S]*?\\?>',
    defaultRisk: 'high',
  },
  // Expression Language (Spring)
  {
    type: 'expression_lang',
    source: '#\\{[^}]*\\}',
    defaultRisk: 'medium',
  },
  // Command substitution
  {
    type: 'dollar_paren',
    source: '\\$\\([^)]*\\)',
    defaultRisk: 'high',
  },
]

// ═══════════════════════════════════════════════════════════════
// 模板注入检测器
// ═══════════════════════════════════════════════════════════════

export class TemplateInjectionGuard {
  private config: TemplateInjectionConfig

  constructor(config?: Partial<TemplateInjectionConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 检测文本中的模板注入
   */
  detect(text: string): TemplateInjectionMatch[] {
    const matches: TemplateInjectionMatch[] = []
    const enabledTypes = new Set(this.config.enabledPatterns)

    for (const patternDef of TEMPLATE_PATTERN_SOURCES) {
      if (!enabledTypes.has(patternDef.type)) continue

      const regex = new RegExp(patternDef.source, 'g')
      let match: RegExpExecArray | null

      while ((match = regex.exec(text)) !== null) {
        const expression = this.extractExpression(match[0], patternDef.type)

        // 跳过过短匹配（可能是正常文本）
        if (expression.length < this.config.minExpressionLength) continue

        // 评估风险等级
        let riskLevel = patternDef.defaultRisk
        if (this.containsDangerousFunction(expression)) {
          riskLevel = 'high'
        }

        matches.push({
          type: patternDef.type,
          match: match[0],
          start: match.index,
          end: match.index + match[0].length,
          riskLevel,
        })
      }
    }

    // 按位置排序
    matches.sort((a, b) => a.start - b.start)

    if (matches.length > 0) {
      logger.info('Template injection detected', {
        count: matches.length,
        types: matches.map(m => m.type),
        riskLevels: matches.map(m => m.riskLevel),
      })
    }

    return matches
  }

  /**
   * 检查是否应该拦截
   */
  check(text: string): { safe: boolean; matches: TemplateInjectionMatch[] } {
    const matches = this.detect(text)
    const highRisk = matches.some(m => m.riskLevel === 'high')

    return {
      safe: !(this.config.blockOnHighRisk && highRisk),
      matches,
    }
  }

  /**
   * 净化文本 — 移除模板注入
   */
  sanitize(text: string): string {
    const matches = this.detect(text)
    // 从后往前替换，避免偏移
    let result = text
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i]
      result = result.slice(0, m.start) + `[REMOVED_${m.type}]` + result.slice(m.end)
    }
    return result
  }

  // ─── 内部方法 ───────────────────────────────────────

  private extractExpression(fullMatch: string, type: TemplateInjectionType): string {
    switch (type) {
      case 'mustache':
        return fullMatch.slice(2, -2).trim()
      case 'dollar_curly':
        return fullMatch.slice(2, -1).trim()
      case 'erb':
        return fullMatch.slice(2, -2).replace(/^[=\-\s]+/, '').trim()
      case 'jinja2':
        return fullMatch.slice(2, -2).trim()
      case 'php':
        return fullMatch.slice(3, -2).trim()
      case 'expression_lang':
        return fullMatch.slice(2, -1).trim()
      case 'dollar_paren':
        return fullMatch.slice(2, -1).trim()
      case 'vue':
        return fullMatch.slice(2, -2).trim()
    }
  }

  private containsDangerousFunction(expression: string): boolean {
    const lower = expression.toLowerCase()
    return this.config.dangerousFunctions.some(fn =>
      lower.includes(fn.toLowerCase()),
    )
  }
}
