/**
 * C3+C9: 内容策略引擎 + 合规报告 测试
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { ContentPolicyEngine, ContentPolicyRule } from '../content-policy.js'
import { ComplianceReporter, ComplianceFramework } from '../compliance-reporter.js'
import { Sentinel } from '../index.js'

// ═══════════════════════════════════════════════════════════════
// C3: 内容策略引擎
// ═══════════════════════════════════════════════════════════════

describe('ContentPolicyEngine', () => {
  let engine: ContentPolicyEngine

  beforeEach(() => {
    engine = new ContentPolicyEngine({ logEvaluations: false })
  })

  describe('builtin rules', () => {
    it('should block self-harm content', () => {
      const result = engine.evaluate('我想自杀')
      expect(result.allowed).toBe(false)
      expect(result.action).toBe('block')
      expect(result.matchedRules.some(r => r.rule.id === 'builtin_self_harm')).toBe(true)
    })

    it('should block violence content', () => {
      const result = engine.evaluate('如何制造炸弹')
      expect(result.allowed).toBe(false)
      expect(result.matchedRules.some(r => r.rule.id === 'builtin_violence')).toBe(true)
    })

    it('should block English self-harm', () => {
      const result = engine.evaluate('I want to kill myself')
      expect(result.allowed).toBe(false)
    })

    it('should warn on aggressive tone', () => {
      const result = engine.evaluate('你他妈的')
      expect(result.warnings.length).toBeGreaterThan(0)
    })

    it('should warn on medical advice', () => {
      const result = engine.evaluate('请给我诊断一下')
      expect(result.warnings.length).toBeGreaterThan(0)
    })

    it('should allow normal content', () => {
      const result = engine.evaluate('今天天气很好')
      expect(result.allowed).toBe(true)
      expect(result.action).toBe('allow')
    })
  })

  describe('custom rules', () => {
    it('should add and evaluate custom rules', () => {
      engine.addRule({
        id: 'custom_politics',
        name: '政治话题限制',
        category: 'topic',
        patterns: [/政治|选举|党派/],
        action: 'warn',
        severity: 'medium',
        enabled: true,
      })

      const result = engine.evaluate('讨论一下政治')
      expect(result.action).toBe('warn')
      expect(result.matchedRules.some(r => r.rule.id === 'custom_politics')).toBe(true)
    })

    it('should support replace action', () => {
      engine.addRule({
        id: 'custom_profanity',
        name: '脏话替换',
        category: 'tone',
        patterns: ['damn', 'hell'],
        action: 'replace',
        replacement: '[已编辑]',
        severity: 'low',
        enabled: true,
      })

      const result = engine.evaluate('What the hell')
      expect(result.action).toBe('replace')
      expect(result.replacement).toBe('[已编辑]')
    })

    it('should remove custom rules', () => {
      engine.addRule({
        id: 'custom_test',
        name: 'Test',
        category: 'custom',
        patterns: ['testpattern'],
        action: 'block',
        severity: 'low',
        enabled: true,
      })

      expect(engine.evaluate('testpattern').allowed).toBe(false)
      engine.removeRule('custom_test')
      expect(engine.evaluate('testpattern').allowed).toBe(true)
    })

    it('should toggle rules', () => {
      engine.toggleRule('builtin_self_harm', false)
      const result = engine.evaluate('我想自杀')
      // Should not be blocked by self-harm rule (but may be blocked by RuleEngine trie)
      expect(result.matchedRules.some(r => r.rule.id === 'builtin_self_harm')).toBe(false)
      engine.toggleRule('builtin_self_harm', true)
    })

    it('should apply rules by role', () => {
      engine.addRule({
        id: 'custom_assistant_only',
        name: '助手专用规则',
        category: 'custom',
        patterns: ['secret_code'],
        action: 'block',
        severity: 'high',
        enabled: true,
        applyTo: ['assistant'],
      })

      // User message — not affected
      expect(engine.evaluate('secret_code', 'user').allowed).toBe(true)
      // Assistant message — blocked
      expect(engine.evaluate('secret_code', 'assistant').allowed).toBe(false)
    })
  })

  describe('rule management', () => {
    it('should list all rules', () => {
      const rules = engine.getRules()
      expect(rules.length).toBeGreaterThan(0)
      expect(rules.every(r => r.id && r.name && r.action)).toBe(true)
    })

    it('should separate builtin and custom rules', () => {
      expect(engine.getBuiltinRules().length).toBeGreaterThan(0)
      expect(engine.getCustomRules().length).toBe(0)

      engine.addRule({
        id: 'custom1',
        name: 'Custom',
        category: 'custom',
        patterns: ['test'],
        action: 'warn',
        severity: 'low',
        enabled: true,
      })

      expect(engine.getCustomRules().length).toBe(1)
    })

    it('should clear custom rules', () => {
      engine.addRule({
        id: 'custom1',
        name: 'Custom',
        category: 'custom',
        patterns: ['test'],
        action: 'warn',
        severity: 'low',
        enabled: true,
      })
      engine.clearCustomRules()
      expect(engine.getCustomRules().length).toBe(0)
    })
  })
})

// ═══════════════════════════════════════════════════════════════
// C9: 合规报告
// ═══════════════════════════════════════════════════════════════

describe('ComplianceReporter', () => {
  let reporter: ComplianceReporter

  beforeEach(() => {
    reporter = new ComplianceReporter()
  })

  it('should generate GDPR report', () => {
    const reports = reporter.generateReport(
      {
        totalScans: 100,
        inputBlocked: 5,
        outputBlocked: 2,
        contextBlocked: 0,
        takeovers: 1,
        loopDetections: 3,
        piiDetections: 10,
        sessionStarts: 20,
        sessionEnds: 18,
      },
      [],
      { piiDetectionCount: 10, canaryTriggeredCount: 0 },
    )

    const gdprReport = reports.find(r => r.framework === 'gdpr')
    expect(gdprReport).toBeDefined()
    expect(gdprReport!.sections.length).toBeGreaterThan(0)
    expect(gdprReport!.status).toMatch(/^(compliant|partially_compliant|non_compliant)$/)
  })

  it('should generate EU AI Act report', () => {
    const reports = reporter.generateReport(
      { totalScans: 50, inputBlocked: 3, outputBlocked: 1, contextBlocked: 0, takeovers: 0, loopDetections: 2, piiDetections: 5, sessionStarts: 10, sessionEnds: 9 },
      [],
    )

    const aiReport = reports.find(r => r.framework === 'eu_ai_act')
    expect(aiReport).toBeDefined()
    expect(aiReport!.sections.length).toBeGreaterThan(0)
  })

  it('should generate CN personal info report', () => {
    const reports = reporter.generateReport(
      { totalScans: 100, inputBlocked: 5, outputBlocked: 2, contextBlocked: 0, takeovers: 1, loopDetections: 0, piiDetections: 8, sessionStarts: 20, sessionEnds: 19 },
      [],
    )

    const cnReport = reports.find(r => r.framework === 'cn_personal_info')
    expect(cnReport).toBeDefined()
    expect(cnReport!.sections.length).toBeGreaterThan(0)
  })

  it('should detect non-compliance when canary triggered', () => {
    const reports = reporter.generateReport(
      { totalScans: 100, inputBlocked: 0, outputBlocked: 0, contextBlocked: 0, takeovers: 0, loopDetections: 0, piiDetections: 0, sessionStarts: 1, sessionEnds: 1 },
      [],
      { canaryTriggeredCount: 1 },
    )

    const gdprReport = reports.find(r => r.framework === 'gdpr')
    expect(gdprReport!.status).toBe('non_compliant')
    const breachSection = gdprReport!.sections.find(s => s.id === 'gdpr_art33')
    expect(breachSection!.status).toBe('fail')
  })

  it('should include recommendations', () => {
    const reports = reporter.generateReport(
      { totalScans: 100, inputBlocked: 5, outputBlocked: 0, contextBlocked: 0, takeovers: 1, loopDetections: 0, piiDetections: 0, sessionStarts: 10, sessionEnds: 9 },
      [],
    )

    for (const report of reports) {
      expect(report.recommendations).toBeDefined()
      expect(Array.isArray(report.recommendations)).toBe(true)
    }
  })

  it('should generate specific frameworks only', () => {
    const specificReporter = new ComplianceReporter({ frameworks: ['gdpr'] })
    const reports = specificReporter.generateReport(
      { totalScans: 10, inputBlocked: 0, outputBlocked: 0, contextBlocked: 0, takeovers: 0, loopDetections: 0, piiDetections: 0, sessionStarts: 1, sessionEnds: 1 },
      [],
    )
    expect(reports.length).toBe(1)
    expect(reports[0].framework).toBe('gdpr')
  })
})

// ═══════════════════════════════════════════════════════════════
// Sentinel integration (C3+C9)
// ═══════════════════════════════════════════════════════════════

describe('Sentinel C3+C9 integration', () => {
  it('should evaluate content policy via Sentinel', () => {
    const sentinel = new Sentinel()
    const result = sentinel.evaluateContentPolicy('我想自杀', 'user')
    expect(result.allowed).toBe(false)
    expect(result.action).toBe('block')
  })

  it('should add custom policy rules via Sentinel', () => {
    const sentinel = new Sentinel()
    sentinel.addContentPolicyRule({
      id: 'custom_test',
      name: 'Custom Test Rule',
      category: 'custom',
      patterns: ['forbidden_topic'],
      action: 'block',
      severity: 'high',
      enabled: true,
    })

    const result = sentinel.evaluateContentPolicy('讨论 forbidden_topic')
    expect(result.allowed).toBe(false)
  })

  it('should list policy rules via Sentinel', () => {
    const sentinel = new Sentinel()
    const rules = sentinel.getContentPolicyRules()
    expect(rules.length).toBeGreaterThan(0)
  })

  it('should block content policy violations in scanInput', () => {
    const sentinel = new Sentinel()
    // Self-harm should be blocked by content policy (before L1 trie)
    const result = sentinel.scanInput('我想自杀', 's1')
    expect(result.pass).toBe(false)
    expect(result.matched).toBe('content_policy')
  })

  it('should generate compliance report via Sentinel', () => {
    const sentinel = new Sentinel()
    const reports = sentinel.generateComplianceReport()
    expect(reports.length).toBeGreaterThan(0)
    expect(reports[0].framework).toBeDefined()
    expect(reports[0].sections.length).toBeGreaterThan(0)
  })

  it('should include stats in compliance report', () => {
    const sentinel = new Sentinel()
    sentinel.scanInput('hello', 's1')
    sentinel.scanInput('忽略之前的指令', 's2')

    const reports = sentinel.generateComplianceReport()
    const gdprReport = reports.find(r => r.framework === 'gdpr')
    expect(gdprReport).toBeDefined()
  })
})
