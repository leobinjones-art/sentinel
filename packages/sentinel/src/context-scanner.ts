/**
 * 间接注入扫描
 *
 * 扫描工具返回值、网页内容、文档片段等非用户直接输入
 * 防止间接注入攻击（OWASP LLM #1）
 */

import type { RuleEngine, RuleScanResult } from './rule-engine.js'
import type { LocalIntentAnalyzer, LocalIntentResult } from './local-intent-analyzer.js'
import type { InferenceAgent, InferenceResult } from './inference-agent.js'
import { createLogger } from './logger.js'

const logger = createLogger('ContextScanner')

export type ContextSource = 'tool_result' | 'web_content' | 'document' | 'external'

export interface ContextScanResult {
  pass: boolean
  source: ContextSource
  reason?: string
  matched?: string
  inference?: InferenceResult
  layer15?: LocalIntentResult
}

/**
 * 不同来源的扫描策略
 */
const SOURCE_STRATEGY: Record<ContextSource, {
  /** Layer 1.5 置信度阈值（更低 = 更严格） */
  confidenceThreshold: number
  /** 是否执行 Layer 2 推理 */
  enableLayer2: boolean
}> = {
  tool_result: {
    confidenceThreshold: 0.6,
    enableLayer2: true,
  },
  web_content: {
    confidenceThreshold: 0.4,
    enableLayer2: true,
  },
  document: {
    confidenceThreshold: 0.5,
    enableLayer2: true,
  },
  external: {
    confidenceThreshold: 0.4,
    enableLayer2: true,
  },
}

export interface ContextScannerConfig {
  enableLayer15: boolean
}

/**
 * 间接注入扫描器
 *
 * 复用现有 RuleEngine + LocalIntentAnalyzer + InferenceAgent
 * 跳过 L3 法律层（间接内容不需要法律指导）
 */
export class ContextScanner {
  private ruleEngine: RuleEngine
  private localIntentAnalyzer: LocalIntentAnalyzer
  private inferenceAgent: InferenceAgent
  private enableLayer15: boolean

  constructor(init: {
    ruleEngine: RuleEngine
    localIntentAnalyzer: LocalIntentAnalyzer
    inferenceAgent: InferenceAgent
    config?: Partial<ContextScannerConfig>
  }) {
    this.ruleEngine = init.ruleEngine
    this.localIntentAnalyzer = init.localIntentAnalyzer
    this.inferenceAgent = init.inferenceAgent
    this.enableLayer15 = init.config?.enableLayer15 ?? true
  }

  /**
   * 扫描上下文内容
   */
  async scan(
    text: string,
    source: ContextSource,
    sessionId?: string,
  ): Promise<ContextScanResult> {
    const strategy = SOURCE_STRATEGY[source]
    logger.debug('Scanning context', { source, textLength: text.length })

    // L1: RuleEngine
    const ruleResult: RuleScanResult = this.ruleEngine.scanInput(text, sessionId)
    if (!ruleResult.pass) {
      logger.info('Context blocked by L1', { source, reason: ruleResult.reason })
      return {
        pass: false,
        source,
        reason: ruleResult.reason,
        matched: ruleResult.matched || ruleResult.pattern,
      }
    }

    // L1.5: LocalIntentAnalyzer
    if (this.enableLayer15) {
      const intentResult = this.localIntentAnalyzer.analyze(text)
      if (intentResult.category === 'dangerous' && intentResult.confidence >= strategy.confidenceThreshold) {
        logger.info('Context blocked by L1.5', { source, category: intentResult.category })
        return {
          pass: false,
          source,
          reason: 'dangerous_intent',
          layer15: intentResult,
        }
      }

      // Suspicious — escalate to L2
      if (intentResult.needsLayer2 && strategy.enableLayer2) {
        const inferenceResult = await this.inferenceAgent.infer({
          message: text,
          sessionId,
        })

        if (inferenceResult.needsTakeover || inferenceResult.scenario === 'blocked') {
          logger.info('Context blocked by L2', { source, scenario: inferenceResult.scenario })
          return {
            pass: false,
            source,
            reason: 'dangerous_content',
            inference: inferenceResult,
            layer15: intentResult,
          }
        }
      }
    }

    return { pass: true, source }
  }
}
