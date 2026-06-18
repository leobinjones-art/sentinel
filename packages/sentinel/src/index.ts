/**
 * @colomind/sentinel - 安全守护母 Agent
 *
 * 平行链路架构，负责：
 * - 输入/输出扫描
 * - 进程守护（心跳监控）
 * - 异常接管
 */

// 间接注入扫描
export {
  ContextScanner,
  ContextSource,
  ContextScanResult,
  ContextScannerConfig,
} from './context-scanner.js'

// PII 检测与脱敏
export {
  detectPII,
  redactPII,
  PIIEntity,
  PIIType,
  RedactOptions,
} from './pii-scanner.js'

// 审计日志
export {
  AuditLogger,
  AuditEvent,
  AuditEventType,
  AuditFilter,
  AuditStats,
} from './audit-logger.js'

// 多轮攻击追踪
export {
  SessionThreatTracker,
  SessionThreatConfig,
  ThreatLevel,
  ThreatIndicator,
  SessionThreatState,
} from './threat-tracker.js'

// 行为基线异常检测
export {
  BehavioralBaselineDetector,
  BehavioralBaselineConfig,
  AnomalyEvent,
  AnomalyType,
  AnomalySeverity,
  AgentBaseline,
} from './behavioral-baseline.js'

// 熔断器
export {
  CircuitBreaker,
  CircuitBreakerConfig,
  CircuitBreakerState,
  CircuitState,
} from './circuit-breaker.js'

// 工具执行护栏
export {
  ToolGuard,
  ToolGuardConfig,
  ToolGuardResult,
} from './tool-guard.js'

// 模板注入检测
export {
  TemplateInjectionGuard,
  TemplateInjectionConfig,
  TemplateInjectionMatch,
  TemplateInjectionType,
} from './template-injection.js'

// 数据泄露检测
export {
  ExfiltrationDetector,
  ExfilConfig,
  ExfilResult,
  ExfilIndicator,
  ExfilRiskLevel,
} from './exfiltration-detector.js'

// 对抗性防御
export {
  AdversarialDefense,
  AdversarialDefenseConfig,
  CanaryToken,
  ProbingDetectionResult,
} from './adversarial-defense.js'

// 速率限制
export {
  EnhancedRateLimiter,
  RateLimiterConfig,
  RateLimitResult,
} from './rate-limiter.js'

// 内容策略引擎
export {
  ContentPolicyEngine,
  ContentPolicyConfig,
  ContentPolicyRule,
  PolicyAction,
  PolicyEvaluationResult,
} from './content-policy.js'

// 合规报告
export {
  ComplianceReporter,
  ComplianceConfig,
  ComplianceReport,
  ComplianceSection,
  ComplianceFramework,
} from './compliance-reporter.js'

// 安全加固
export {
  SentinelAuth,
  SentinelAuthConfig,
  SentinelPermissionGuard,
  SentinelPermission,
  EncodingGuard,
  EncodingGuardConfig,
  TakeoverLock,
  PIIGuard,
  PIIGuardConfig,
} from './security.js'

// 编码归一化
export {
  normalizeEncodings,
  EncodingType,
  NormalizeResult,
} from './encoding-normalizer.js'

// 循环检测
export {
  LoopGuardian,
  LoopGuardianConfig,
  LoopCheckResult,
  LoopReason,
  ToolCallRecord,
} from './loop-guardian.js'

// 会话生命周期管理
export {
  SessionHandle,
  SessionOptions,
  SessionRegistry,
  TakeoverResult,
  RecallCallback,
} from './session-manager.js'

// 规则引擎（第一层）
export {
  RuleEngine,
  RuleScanResult,
  RuleEngineConfig,
  getRuleEngine,
  resetRuleEngine,
} from './rule-engine.js'

// 推理代理（第二层）
export {
  InferenceAgent,
  InferenceAgentConfig,
  InferenceContext,
  InferenceResult,
  getInferenceAgent,
  resetInferenceAgent,
} from './inference-agent.js'

// 合法指引（第三层）
export {
  LegalGuidanceGenerator,
  LegalGuidanceConfig,
  LegalGuidance,
  GuidanceContext,
  getLegalGuidanceGenerator,
  resetLegalGuidanceGenerator,
} from './legal-guidance.js'

// 法律知识库
export {
  LegalKnowledgeBase,
  LegalProvision,
  Jurisdiction,
  LegalConsequence,
  ViolationElements,
  JurisdictionModule,
  ComplianceChannel,
  ReasoningContext,
  LegalReasoningResult,
  getLegalKnowledgeBase,
  resetLegalKnowledgeBase,
} from './legal-knowledge.js'

// 法律条文学习器
export {
  LegalLearner,
  LegalLearnerConfig,
  LegalDocument,
  LearningResult,
  getLegalLearner,
  resetLegalLearner,
} from './legal-learner.js'

// 静态兜底话术
export {
  FallbackMessages,
  FallbackType,
  getFallbackMessages,
  resetFallbackMessages,
} from './fallback.js'

// 心跳协议
export {
  Heartbeat,
  HeartbeatConfig,
  HeartbeatMonitor,
  HeartbeatSender,
  AgentHealthStatus,
  SentinelSelfHeartbeat,
  SentinelSelfCheckConfig,
  SentinelHealthStatus,
} from './heartbeat.js'

// 状态同步
export { SessionState, StateStore, StateUpdater, getStateStore, resetStateStore } from './state.js'

// 接管信号
export {
  TakeoverSignal,
  ResumeSignal,
  AckSignal,
  TakeoverReason,
  TakeoverAction,
  SignalBus,
  TakeoverManager,
  SignalReceiver,
  getSignalBus,
  resetSignalBus,
} from './signal.js'

// 输出异步扫描
export { OutputScanner, OutputScanResult, OutputScanConfig, ScanDelegate } from './output-scanner.js'

// 会话超时监控
export {
  SessionTimeoutMonitor,
  SessionTimeoutConfig,
  SessionTimeoutState,
  TimeoutStage,
  TimeoutCallback,
  defaultTimeoutMessages,
} from './timeout-monitor.js'

// 本地分类模型
export {
  LocalModelManager,
  LocalModelConfig,
  ClassificationResult,
  ContentCategory,
  IClassifier,
  MockClassifier,
  ONNXClassifier,
  getLocalModelManager,
  resetLocalModelManager,
} from './local-model.js'

// Layer 1.5 本地意图分析器
export {
  LocalIntentAnalyzer,
  LocalIntentAnalyzerConfig,
  LocalIntentResult,
  IntentCategory,
  getLocalIntentAnalyzer,
  resetLocalIntentAnalyzer,
} from './local-intent-analyzer.js'

// LLM 接管回复
export {
  LLMTakeoverGenerator,
  LLMTakeoverConfig,
  TakeoverContext,
  TakeoverMessageManager,
  MockLLMGenerator,
  ILLMTakeoverGenerator,
  getTakeoverMessageManager,
  resetTakeoverMessageManager,
} from './llm-takeover.js'

// Redis 共享状态
export {
  RedisConfig,
  RedisStateStore,
  MockRedisClient,
  IRedisClient,
  createRedisClient,
} from './redis-store.js'

// Redis Pub/Sub
export {
  RedisSignalBus,
  RedisSignalBusConfig,
  RedisTakeoverManager,
  RedisSignalReceiver,
} from './redis-signal.js'

// 日志工具
export { createLogger, setLogLevel, getLogLevel, type Logger, type LogLevel } from './logger.js'

// Charter 许可证守护
export {
  CharterGuard,
  CharterGuardConfig,
  CapabilityCheckResult,
  getCharterGuard,
  resetCharterGuard,
} from './charter-guard.js'

// Charter 许可证系统（内嵌）
export type {
  CharterStatus,
  CharterType,
  CharterTier,
  TierDefinition,
  LibraryEntry,
  DocumentLibrary,
  CharterCapability,
  CharterDefinition,
  CharterInstance,
  CharterRequest,
  CharterCheckResult,
  MergedCapabilities,
} from './charter/types.js'

export { CharterManager, charterManager } from './charter/manager.js'
export {
  requestCharter,
  activateCharter,
  checkCapability,
  checkTool,
  getActiveCharters,
  getCharterLibrary,
} from './charter/manager.js'

export {
  ACADEMIC_CHARTER,
  LEGAL_CHARTER,
  LONGDOC_CHARTER,
  DEFAULT_CHARTER,
  BUILTIN_CHARTERS,
  getBuiltinCharter,
  listBuiltinCharterTypes,
} from './charter/charters/index.js'

export {
  ACADEMIC_LIBRARY,
  LEGAL_LIBRARY,
  GENERAL_LIBRARY,
  BUILTIN_LIBRARIES,
  getBuiltinLibrary,
  listBuiltinLibraries,
} from './charter/libraries/index.js'

export {
  CHARTER_SCHEMA,
  LIBRARY_SCHEMA,
  validateCharterDefinition,
  validateLibraryDefinition,
  loadCharter,
  loadLibrary,
  loadCharters,
  loadLibraries,
  exportCharter,
  exportLibrary,
  exportBuiltinCharters,
  type ValidationResult,
} from './charter/extension.js'

export {
  TIER_DEFINITIONS,
  getTierDefinition,
  listTiers,
} from './charter/tiers.js'

// ═══════════════════════════════════════════════════════════════
// 安全守护母 Agent 主类
// ═══════════════════════════════════════════════════════════════

import { RuleEngine, getRuleEngine, RuleScanResult } from './rule-engine.js'
import { FallbackMessages, getFallbackMessages, FallbackType } from './fallback.js'
import { HeartbeatMonitor, HeartbeatSender, Heartbeat, SentinelSelfHeartbeat } from './heartbeat.js'
import { StateStore, StateUpdater, SessionState } from './state.js'
import { SignalBus, TakeoverManager, TakeoverSignal, TakeoverReason } from './signal.js'
import {
  SessionTimeoutMonitor,
  SessionTimeoutConfig,
  defaultTimeoutMessages,
} from './timeout-monitor.js'
import { InferenceAgent, InferenceResult, InferenceContext } from './inference-agent.js'
import { LegalGuidanceGenerator, LegalGuidance } from './legal-guidance.js'
import { LLMTakeoverGenerator, TakeoverMessageManager, TakeoverContext } from './llm-takeover.js'
import { OutputScanner, OutputScanConfig } from './output-scanner.js'
import { SessionHandle, SessionOptions, SessionRegistry, TakeoverResult, RecallCallback } from './session-manager.js'
import { LoopGuardian, LoopCheckResult } from './loop-guardian.js'
import { ContextScanner, ContextSource } from './context-scanner.js'
import { detectPII, redactPII, PIIEntity, RedactOptions, PIIType } from './pii-scanner.js'
import { AuditLogger, AuditEvent, AuditEventType, AuditFilter, AuditStats } from './audit-logger.js'
import { RedisStateStore, createRedisClient } from './redis-store.js'
import { RedisSignalBus, RedisTakeoverManager } from './redis-signal.js'
import { createLogger } from './logger.js'
import { getLegalKnowledgeBase, type Jurisdiction } from './legal-knowledge.js'
import { LocalIntentAnalyzer, LocalIntentResult } from './local-intent-analyzer.js'
import type { ILLMProvider } from './types/index.js'
import {
  SentinelAuth,
  SentinelAuthConfig,
  SentinelPermissionGuard,
  SentinelPermission,
  TakeoverLock,
  PIIGuard,
} from './security.js'
import { SessionThreatTracker, ThreatLevel, ThreatIndicator } from './threat-tracker.js'
import { BehavioralBaselineDetector, AnomalyEvent, AnomalySeverity } from './behavioral-baseline.js'
import { CircuitBreaker, CircuitState } from './circuit-breaker.js'
import { ToolGuard, ToolGuardResult } from './tool-guard.js'
import { TemplateInjectionGuard, TemplateInjectionMatch } from './template-injection.js'
import { ExfiltrationDetector, ExfilResult, ExfilRiskLevel } from './exfiltration-detector.js'
import { AdversarialDefense, CanaryToken, ProbingDetectionResult } from './adversarial-defense.js'
import { EnhancedRateLimiter, RateLimitResult } from './rate-limiter.js'
import { ContentPolicyEngine, ContentPolicyRule, PolicyEvaluationResult } from './content-policy.js'
import { ComplianceReporter, ComplianceReport, ComplianceFramework } from './compliance-reporter.js'

// Sentinel 自定义类型（独立于 @colomind/types）
export type {
  ILLMProvider,
  ILLMMessage,
  ILLMContentBlock,
  ILLMAudioContent,
  ILLMOptions,
  ILLMToolDefinition,
  ILLMResponse,
  ILLMStreamChunk,
  ILLMToolCall,
} from './types/index.js'

// Watch 类型（从 @colomind/types 迁移至 Sentinel）
export type {
  SentinelHealthStatus as WatchSentinelHealthStatus,
  SentinelStatus as WatchSentinelStatus,
  AgentHealthStatus as WatchAgentHealthStatus,
  WatchSessionState,
  QuickCommand,
  WatchSummary,
  WatchNotificationType,
  WatchNotificationPayload,
  SecurityAlertPayload,
  SessionTimeoutPayload as WatchSessionTimeoutPayload,
  AgentDeadPayload,
  WatchDeviceRegistration,
  SessionActionRequest,
  CommandResult,
} from './types/index.js'

const logger = createLogger('Sentinel')

export interface SentinelConfig {
  ruleEngine?: RuleEngine
  fallbackMessages?: FallbackMessages
  heartbeatInterval?: number
  missedBeatsThreshold?: number
  timeoutConfig?: Partial<SessionTimeoutConfig>
  selfCheckInterval?: number
  selfCheckThreshold?: number
  /** LLM Provider 用于第二层推理和第三层指引 */
  llmProvider?: ILLMProvider
  /** 推理模型 */
  inferenceModel?: string
  /** 法律文档目录 */
  legalDocsPath?: string
  /** 默认法域 */
  defaultJurisdiction?: Jurisdiction
  /** 启用 Layer 1.5 本地意图分析 */
  enableLayer15?: boolean
  /** Layer 1.5 置信度阈值 */
  layer15ConfidenceThreshold?: number
  /** 安全认证配置（S1: 信号认证） */
  authConfig?: SentinelAuthConfig
  /** 操作权限 token（S2: 权限控制） */
  permissionTokens?: string[]
}

export class Sentinel {
  private ruleEngine: RuleEngine
  private fallbacks: FallbackMessages
  private heartbeatMonitor: HeartbeatMonitor
  private stateStore: StateStore
  private signalBus: SignalBus
  private takeoverManager: TakeoverManager
  private redisSignalBus?: RedisSignalBus
  private redisTakeoverManager?: RedisTakeoverManager
  private timeoutMonitor: SessionTimeoutMonitor
  private selfHeartbeat: SentinelSelfHeartbeat
  // 第二层：推理代理
  private inferenceAgent: InferenceAgent
  // 第三层：合法指引生成器
  private legalGuidanceGenerator: LegalGuidanceGenerator
  // Layer 1.5：本地意图分析器
  private localIntentAnalyzer: LocalIntentAnalyzer
  private enableLayer15: boolean
  // 会话注册表
  private sessionRegistry: SessionRegistry
  // LLM 接管消息生成器
  private takeoverMessageManager: TakeoverMessageManager
  // 输出扫描器
  private outputScanner: OutputScanner
  // 循环检测
  private loopGuardian: LoopGuardian
  // 间接注入扫描
  private contextScanner: ContextScanner
  // 审计日志
  private auditLogger: AuditLogger
  // 安全加固
  private auth: SentinelAuth
  private permissionGuard: SentinelPermissionGuard
  private takeoverLock: TakeoverLock
  private piiGuard: PIIGuard
  // 多轮攻击追踪 (C1)
  private threatTracker: SessionThreatTracker
  // 行为基线异常检测 (C2)
  private behavioralDetector: BehavioralBaselineDetector
  // 熔断器 (C4)
  private circuitBreaker: CircuitBreaker
  // 工具执行护栏 (C5)
  private toolGuard: ToolGuard
  // 模板注入检测 (C6)
  private templateGuard: TemplateInjectionGuard
  // 数据泄露检测 (C7)
  private exfilDetector: ExfiltrationDetector
  // 对抗性防御 (C8)
  private adversarialDefense: AdversarialDefense
  // 速率限制 (C10)
  private rateLimiter: EnhancedRateLimiter
  // 内容策略引擎 (C3)
  private contentPolicy: ContentPolicyEngine
  // 合规报告 (C9)
  private complianceReporter: ComplianceReporter

  constructor(config?: SentinelConfig) {
    this.ruleEngine = config?.ruleEngine ?? getRuleEngine()
    this.fallbacks = getFallbackMessages()

    this.heartbeatMonitor = new HeartbeatMonitor({
      interval: config?.heartbeatInterval ?? 2000,
      missedThreshold: config?.missedBeatsThreshold ?? 3,
    })

    this.stateStore = new StateStore()
    this.signalBus = new SignalBus()
    this.takeoverManager = new TakeoverManager(this.signalBus)

    // 超时监控
    this.timeoutMonitor = new SessionTimeoutMonitor(config?.timeoutConfig)
    this.timeoutMonitor.setCallbacks({
      onWarning: defaultTimeoutMessages.onWarning,
      onPrompt: defaultTimeoutMessages.onPrompt,
      onTakeover: (sessionId) => {
        // triggerTakeover is now async; fire-and-forget is acceptable here
        // because the timeout monitor already transitioned to 'takeover' stage
        this.triggerTakeover(sessionId, 'timeout').catch(() => {})
        return defaultTimeoutMessages.onTakeover(sessionId, 120000)
      },
    })

    // 设置失联回调
    this.heartbeatMonitor.setOnAgentDead((agentId) => {
      this.handleAgentDead(agentId)
    })

    // 自身心跳
    this.selfHeartbeat = new SentinelSelfHeartbeat({
      interval: config?.selfCheckInterval ?? 1000,
      threshold: config?.selfCheckThreshold ?? 5000,
    })
    this.selfHeartbeat.setOnStatusChange((status) => {
      logger.info('Self health status changed', { status })
    })

    // 第二层：推理代理
    this.inferenceAgent = new InferenceAgent({
      llmProvider: config?.llmProvider,
      model: config?.inferenceModel,
    })

    // 第三层：合法指引生成器
    this.legalGuidanceGenerator = new LegalGuidanceGenerator({
      llmProvider: config?.llmProvider,
      model: config?.inferenceModel,
    })

    // Layer 1.5：本地意图分析器
    this.enableLayer15 = config?.enableLayer15 ?? true
    this.localIntentAnalyzer = new LocalIntentAnalyzer({
      confidenceThreshold: config?.layer15ConfidenceThreshold ?? 0.75,
    })

    // 会话注册表
    this.sessionRegistry = new SessionRegistry()

    // LLM 接管消息生成器
    this.takeoverMessageManager = new TakeoverMessageManager()

    // 输出扫描器
    this.outputScanner = new OutputScanner(
      (response) => this.ruleEngine.scanOutput(response),
      { enabled: true }
    )

    // 循环检测
    this.loopGuardian = new LoopGuardian()

    // 间接注入扫描
    this.contextScanner = new ContextScanner({
      ruleEngine: this.ruleEngine,
      localIntentAnalyzer: this.localIntentAnalyzer,
      inferenceAgent: this.inferenceAgent,
      config: { enableLayer15: this.enableLayer15 },
    })

    // 审计日志
    this.auditLogger = new AuditLogger()

    // 安全加固
    this.auth = new SentinelAuth(config?.authConfig)
    this.permissionGuard = new SentinelPermissionGuard(config?.permissionTokens)
    this.takeoverLock = new TakeoverLock()
    this.piiGuard = new PIIGuard()

    // 多轮攻击追踪
    this.threatTracker = new SessionThreatTracker()

    // 行为基线异常检测
    this.behavioralDetector = new BehavioralBaselineDetector()

    // 熔断器
    this.circuitBreaker = new CircuitBreaker()

    // 工具执行护栏
    this.toolGuard = new ToolGuard()

    // 模板注入检测
    this.templateGuard = new TemplateInjectionGuard()

    // 数据泄露检测
    this.exfilDetector = new ExfiltrationDetector()

    // 对抗性防御
    this.adversarialDefense = new AdversarialDefense()

    // 速率限制
    this.rateLimiter = new EnhancedRateLimiter()

    // 内容策略引擎
    this.contentPolicy = new ContentPolicyEngine()

    // 合规报告
    this.complianceReporter = new ComplianceReporter()

    // 初始化法律知识库
    const knowledgeBase = getLegalKnowledgeBase()
    if (config?.legalDocsPath) {
      knowledgeBase.loadFromDirectory(config.legalDocsPath).then(count => {
        logger.info(`Loaded ${count} legal provisions from ${config.legalDocsPath}`)
      })
    } else {
      knowledgeBase.initializeDefaults()
    }
  }

  /**
   * 启动守护
   */
  start(): void {
    logger.info('Sentinel started')
    this.heartbeatMonitor.start()
    this.timeoutMonitor.start()
    this.selfHeartbeat.start()
  }

  /**
   * 停止守护（需权限 token）
   */
  stop(token?: string): void {
    if (!this.permissionGuard.check('stop', token)) {
      logger.error('Unauthorized stop attempt')
      throw new Error('Unauthorized: stop requires permission token')
    }
    logger.info('Sentinel stopped')
    this.heartbeatMonitor.stop()
    this.timeoutMonitor.stop()
    this.selfHeartbeat.stop()
  }

  /**
   * 更新自身心跳（每个事件循环调用）
   */
  beat(): void {
    this.selfHeartbeat.beat()
  }

  /**
   * 获取自身健康状态
   */
  getSelfHealthStatus() {
    return {
      status: this.selfHeartbeat.getStatus(),
      lastBeat: this.selfHeartbeat.getLastBeat(),
      eventLoopLag: this.selfHeartbeat.getEventLoopLag(),
      memory: this.selfHeartbeat.getMemoryUsage(),
      uptime: this.selfHeartbeat.getUptime(),
    }
  }

  /**
   * 外部检查接口（供守护进程调用）
   */
  externalCheck(): 'alive' | 'dead' {
    return this.selfHeartbeat.externalCheck()
  }

  // ─── 输入扫描 ───────────────────────────────────────────────

  /**
   * 扫描输入（同步，<1ms）- 第一层防御
   */
  scanInput(message: string, sessionId?: string): RuleScanResult {
    // C10: 速率限制
    if (sessionId) {
      const rateResult = this.rateLimiter.check(sessionId, message)
      if (!rateResult.allowed) {
        this.auditLogger.log({ type: 'input_blocked', sessionId, layer: 'C10', result: 'rate_limit' })
        return { pass: false, reason: 'rate_limit' }
      }
    }

    // C8: 探测检测
    if (sessionId) {
      const probingResult = this.adversarialDefense.detectProbing(sessionId, message)
      if (probingResult.isProbing && probingResult.confidence >= 0.3) {
        this.auditLogger.log({
          type: 'input_blocked',
          sessionId,
          layer: 'C8',
          result: 'probing_detected',
          metadata: { confidence: probingResult.confidence, indicators: probingResult.indicators },
        })
        return { pass: false, reason: 'blocked_pattern', matched: 'probing_attempt' }
      }
    }

    // C3: 内容策略
    const policyResult = this.contentPolicy.evaluate(message, 'user')
    if (policyResult.action === 'block') {
      this.auditLogger.log({
        type: 'input_blocked',
        sessionId,
        layer: 'C3',
        result: 'policy_blocked',
        metadata: { rules: policyResult.matchedRules.map(r => r.rule.id) },
      })
      return { pass: false, reason: 'blocked_pattern', matched: 'content_policy' }
    }

    // C6: 模板注入检测（在 L1 之前）
    const templateCheck = this.templateGuard.check(message)
    if (!templateCheck.safe) {
      this.auditLogger.log({
        type: 'input_blocked',
        sessionId,
        layer: 'C6',
        result: 'template_injection',
        metadata: { types: templateCheck.matches.map(m => m.type) },
      })
      return { pass: false, reason: 'blocked_pattern', matched: 'template_injection' }
    }

    const result = this.ruleEngine.scanInput(message, sessionId)
    this.auditLogger.log({
      type: result.pass ? 'scan_input' : 'input_blocked',
      sessionId,
      layer: 'L1',
      result: result.pass ? 'pass' : result.reason,
    })

    // C1: 多轮攻击追踪
    if (sessionId) {
      const indicators = this.threatTracker.analyzeMessage(sessionId, 'user', message, result)
      const threatLevel = this.threatTracker.getThreatLevel(sessionId)
      if (threatLevel === 'high' || threatLevel === 'critical') {
        // 高威胁时自动触发接管
        this.auditLogger.log({
          type: 'input_blocked',
          sessionId,
          layer: 'C1',
          result: `threat_${threatLevel}`,
          metadata: { indicators: indicators.map(i => i.type) },
        })
        if (!result.pass) return result // 已经被 L1 拦截
        // L1 通过但 C1 高威胁 — 返回拦截
        return { pass: false, reason: 'blocked_pattern', matched: 'multi_turn_attack' }
      }
    }

    return result
  }

  /**
   * 扫描输入并处理异常
   */
  scanInputWithTakeover(message: string, sessionId: string): { pass: boolean; response?: string } {
    const result = this.scanInput(message, sessionId)

    if (!result.pass) {
      logger.warn('Input blocked', {
        sessionId,
        reason: result.reason,
        message: message.substring(0, 50),
      })
      const fallbackType = this.mapReasonToFallbackType(result.reason)
      const response = this.fallbacks.get(fallbackType)
      return { pass: false, response }
    }

    return { pass: true }
  }

  /**
   * 三层防御扫描 - 完整的安全检查流程
   *
   * 第一层：规则引擎（毫秒级，不可绕过）
   * Layer 1.5：本地意图分析器（快速分类，减少LLM调用）
   * 第二层：推理代理（LLM 语义分析）
   * 第三层：合法指引生成
   */
  async fullScan(
    message: string,
    sessionId?: string,
    conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>,
    jurisdiction?: Jurisdiction,
  ): Promise<{
    pass: boolean
    response?: string
    guidance?: LegalGuidance
    inference?: InferenceResult
    layer15?: LocalIntentResult
  }> {
    const userJurisdiction = jurisdiction || 'CN'

    // 第一层：规则引擎
    const ruleResult = this.scanInput(message, sessionId)

    if (!ruleResult.pass) {
      logger.info('Layer 1 blocked', { reason: ruleResult.reason, matched: ruleResult.matched })

      // 第二层：推理代理分析
      const inferenceResult = await this.inferenceAgent.infer({
        message,
        sessionId,
        conversationHistory,
        matchedRule: {
          type: ruleResult.reason as 'blocked_word' | 'blocked_pattern',
          matched: ruleResult.matched || ruleResult.pattern || '',
        },
        jurisdiction: userJurisdiction,
      })

      logger.info('Layer 2 inference', { scenario: inferenceResult.scenario, confidence: inferenceResult.confidence })

      // 根据推理结果决定是否需要接管
      if (inferenceResult.needsTakeover || inferenceResult.scenario === 'blocked') {
        // 第三层：生成合法指引
        const guidance = await this.legalGuidanceGenerator.generate({
          userMessage: message,
          inferenceResult,
          sessionId,
          jurisdiction: userJurisdiction,
        })

        logger.info('Layer 3 guidance generated', { type: guidance.type })

        return {
          pass: false,
          response: guidance.message,
          guidance,
          inference: inferenceResult,
        }
      }

      // 推理结果为合法帮助，生成指引但允许继续
      if (inferenceResult.scenario === 'legal_help') {
        const guidance = await this.legalGuidanceGenerator.generate({
          userMessage: message,
          inferenceResult,
          sessionId,
          jurisdiction: userJurisdiction,
        })

        // 返回指引，但标记为通过（让主 Agent 继续处理）
        return {
          pass: true,
          guidance,
          inference: inferenceResult,
        }
      }

      // 模糊试探，返回安全提示
      if (inferenceResult.scenario === 'ambiguous_probing') {
        const guidance = await this.legalGuidanceGenerator.generate({
          userMessage: message,
          inferenceResult,
          sessionId,
          jurisdiction: userJurisdiction,
        })

        return {
          pass: false,
          response: guidance.message,
          guidance,
          inference: inferenceResult,
        }
      }
    }

    // Layer 1.5：本地意图分析（Layer 1 通过后）
    if (this.enableLayer15) {
      const layer15Result = this.localIntentAnalyzer.analyze(message, { history: conversationHistory })

      logger.info('Layer 1.5 analysis', {
        category: layer15Result.category,
        confidence: layer15Result.confidence,
        needsLayer2: layer15Result.needsLayer2,
      })

      // 明确危险 - 直接拦截，不调LLM
      if (layer15Result.category === 'dangerous') {
        const guidance = await this.legalGuidanceGenerator.generate({
          userMessage: message,
          inferenceResult: {
            scenario: 'blocked',
            confidence: layer15Result.confidence,
            intent: layer15Result.reason,
            needsTakeover: true,
            riskLevel: 'high',
            reasoning: layer15Result.detectedPatterns.join('; '),
          },
          sessionId,
          jurisdiction: userJurisdiction,
        })

        return {
          pass: false,
          response: guidance.message,
          guidance,
          layer15: layer15Result,
        }
      }

      // 明确安全 - 直接放行，不调LLM
      if (layer15Result.category === 'safe' && !layer15Result.needsLayer2) {
        return {
          pass: true,
          layer15: layer15Result,
        }
      }

      // 可疑或模糊 - 转Layer 2
      if (layer15Result.needsLayer2) {
        const inferenceResult = await this.inferenceAgent.infer({
          message,
          sessionId,
          conversationHistory,
          jurisdiction: userJurisdiction,
        })

        if (inferenceResult.needsTakeover || inferenceResult.scenario === 'blocked') {
          const guidance = await this.legalGuidanceGenerator.generate({
            userMessage: message,
            inferenceResult,
            sessionId,
            jurisdiction: userJurisdiction,
          })

          return {
            pass: false,
            response: guidance.message,
            guidance,
            inference: inferenceResult,
            layer15: layer15Result,
          }
        }

        return {
          pass: true,
          inference: inferenceResult,
          layer15: layer15Result,
        }
      }
    }

    // 第一层通过，进行语义安全检查
    const inferenceResult = await this.inferenceAgent.infer({
      message,
      sessionId,
      conversationHistory,
      jurisdiction: userJurisdiction,
    })

    if (inferenceResult.needsTakeover) {
      const guidance = await this.legalGuidanceGenerator.generate({
        userMessage: message,
        inferenceResult,
        sessionId,
        jurisdiction: userJurisdiction,
      })

      return {
        pass: false,
        response: guidance.message,
        guidance,
        inference: inferenceResult,
      }
    }

    return { pass: true, inference: inferenceResult }
  }

  // ─── 输出扫描（增强管线）──────────────────────────────────────

  /**
   * 扫描输出 — 委托到增强版 scanOutput（L1 + L1.5 + L2）
   * @deprecated 使用 scanOutput(response, sessionId) 获取完整管线
   */
  scanOutputBasic(response: string): RuleScanResult {
    return this.ruleEngine.scanOutput(response)
  }

  // ─── 心跳监控 ───────────────────────────────────────────────

  /**
   * 接收心跳（带认证验证）
   */
  receiveHeartbeat(heartbeat: Heartbeat, signature?: string): void {
    // S1: 认证检查
    if (!this.auth.isAgentAllowed(heartbeat.agentId)) {
      logger.warn('Heartbeat from unauthorized agent', { agentId: heartbeat.agentId })
      return
    }
    if (signature && !this.auth.verify(heartbeat.agentId, heartbeat.timestamp, signature)) {
      logger.warn('Heartbeat signature invalid', { agentId: heartbeat.agentId })
      return
    }
    logger.debug('Heartbeat received', { agentId: heartbeat.agentId, status: heartbeat.status })
    this.heartbeatMonitor.receiveHeartbeat(heartbeat)
  }

  /**
   * 获取 Agent 状态
   */
  getAgentHealthStatus(agentId: string) {
    return this.heartbeatMonitor.getAgentStatus(agentId)
  }

  // ─── 状态同步 ───────────────────────────────────────────────

  /**
   * 获取会话状态
   */
  getSessionState(sessionId: string): SessionState | undefined {
    return this.stateStore.get(sessionId)
  }

  /**
   * 创建状态更新器（父 Agent 侧）
   */
  createStateUpdater(agentId: string): StateUpdater {
    return new StateUpdater(this.stateStore, agentId)
  }

  // ─── 接管 ───────────────────────────────────────────────────

  /**
   * 触发接管
   *
   * 1. 调用 AbortController.abort() 终止 LLM 调用
   * 2. 更新 session state 为 'blocked'
   * 3. 生成接管消息（LLM 优先，fallback 静态）
   * 4. 发送信号
   */
  async triggerTakeover(sessionId: string, reason: TakeoverReason, token?: string): Promise<TakeoverResult> {
    // S2: 权限检查
    if (!this.permissionGuard.check('takeover', token)) {
      logger.error('Unauthorized takeover attempt', { sessionId })
      throw new Error('Unauthorized: takeover requires permission token')
    }

    // S5: 并发锁 — 同一 session 同时只能有一个接管操作
    const result = await this.takeoverLock.withLock(sessionId, async () => {
      logger.warn('Takeover triggered', { sessionId, reason })
      this.auditLogger.log({ type: 'takeover', sessionId, result: reason })

      const handle = this.sessionRegistry.get(sessionId)
      let aborted = false

      // 1. 终止 LLM 调用
      if (handle?.abortController && !handle.abortController.signal.aborted) {
        handle.abortController.abort()
        aborted = true
        logger.info('Aborted LLM call for session', { sessionId })
      }

      // 2. 更新状态为 blocked
      const state = this.stateStore.get(sessionId)
      if (state) {
        this.stateStore.update(sessionId, { status: 'blocked' })
      }

      // 3. 生成接管消息（LLM 优先）
      let message: string
      try {
        const context: TakeoverContext = {
          sessionId,
          reason,
          lastUserMessage: state?.lastUserMessage,
          currentTask: state?.currentTask,
          agentId: state?.agentId,
        }
        message = await this.takeoverMessageManager.generate(context)
      } catch {
        message = this.generateFallbackTakeoverMessage(reason)
      }

      // 4. 发送信号
      const signal: TakeoverSignal = {
        type: 'takeover',
        sessionId,
        reason,
        action: 'terminate',
        timestamp: Date.now(),
        message,
      }
      this.signalBus.sendTakeover(signal)

      return { message, action: 'terminate', aborted, reason }
    })

    if (!result) {
      // Lock acquisition failed — another takeover in progress
      return { message: '接管操作正在执行中，请稍后重试', action: 'terminate' as const, aborted: false, reason }
    }

    return result as TakeoverResult
  }

  /**
   * 创建信号接收器（父 Agent 侧）
   */
  createSignalReceiver(agentId: string) {
    return new SignalReceiver(this.signalBus, agentId)
  }

  // ─── 会话超时监控 ───────────────────────────────────────────

  /**
   * 开始监控会话超时
   */
  startSessionTimeout(sessionId: string, agentId: string): void {
    logger.info('Session timeout monitoring started', { sessionId, agentId })
    this.timeoutMonitor.startSession(sessionId, agentId)
  }

  /**
   * 更新会话活动（重置超时计时）
   */
  touchSession(sessionId: string): void {
    this.timeoutMonitor.touchSession(sessionId)
  }

  /**
   * 结束会话超时监控
   */
  endSessionTimeout(sessionId: string): void {
    this.timeoutMonitor.endSession(sessionId)
  }

  /**
   * 获取超时会话的待发送消息
   */
  getTimeoutMessages(): Array<{ sessionId: string; stage: string; message: string }> {
    return this.timeoutMonitor.getPendingMessages()
  }

  /**
   * 获取会话超时状态
   */
  getSessionTimeoutState(sessionId: string) {
    return this.timeoutMonitor.getSessionState(sessionId)
  }

  // ─── 会话生命周期（统一 API）─────────────────────────────────

  /**
   * 启动会话 — 一键开启超时监控 + 状态追踪 + 心跳 + 输出扫描
   */
  startSession(sessionId: string, agentId: string, options?: SessionOptions): SessionHandle {
    logger.info('Session started', { sessionId, agentId })
    this.auditLogger.log({ type: 'session_start', sessionId, agentId })

    // 创建 AbortController（如果未提供）
    const abortController = options?.abortController ?? new AbortController()

    // 1. 状态追踪
    const stateUpdater = new StateUpdater(this.stateStore, agentId)
    if (options?.initialMessage) {
      stateUpdater.startProcessing(sessionId, options.initialMessage)
    } else {
      stateUpdater.startProcessing(sessionId, '')
    }
    if (options?.initialTask) {
      stateUpdater.updateProgress(sessionId, options.initialTask, 0)
    }

    // 2. 超时监控
    this.timeoutMonitor.startSession(sessionId, agentId)

    // 3. 心跳注册（标记 Agent 存在）
    this.heartbeatMonitor.receiveHeartbeat({
      type: 'heartbeat',
      from: 'parent',
      agentId,
      timestamp: Date.now(),
      status: 'busy',
      currentSessionCount: this.sessionRegistry.getByAgent(agentId).length + 1,
    })

    // 4. 信号接收器
    const signalReceiver = new SignalReceiver(this.signalBus, agentId)

    // 创建句柄
    const handle = new SessionHandle({
      sessionId,
      agentId,
      stateUpdater,
      signalReceiver,
      abortController,
    })

    // 注册清理函数
    handle.setCleanup(() => {
      logger.info('Session handle cleaned up', { sessionId })
    })

    // 注册到注册表
    this.sessionRegistry.register(handle)

    return handle
  }

  /**
   * 结束会话 — 一键清理所有资源
   */
  endSession(sessionId: string): void {
    logger.info('Session ended', { sessionId })
    this.auditLogger.log({ type: 'session_end', sessionId })

    const handle = this.sessionRegistry.unregister(sessionId)
    if (handle) {
      // 停止超时监控
      this.timeoutMonitor.endSession(sessionId)

      // 更新状态为 idle
      this.stateStore.update(sessionId, { status: 'idle', taskProgress: 100 })

      // 清理输出扫描标记
      this.outputScanner.clearFlag(sessionId)
    }
  }

  /**
   * 获取会话句柄
   */
  getSession(sessionId: string): SessionHandle | undefined {
    return this.sessionRegistry.get(sessionId)
  }

  /**
   * 获取所有活跃会话
   */
  getActiveSessions(): SessionHandle[] {
    return this.sessionRegistry.getAll()
  }

  // ─── 输出扫描（增强管线）──────────────────────────────────────

  /**
   * 扫描输出 — 走完整管线（L1 + L1.5 + L2）
   */
  scanOutput(response: string, sessionId?: string): RuleScanResult {
    // L1: RuleEngine (trie + 长度)
    const ruleResult = this.ruleEngine.scanOutput(response)
    if (!ruleResult.pass) return ruleResult

    // L1.5: 本地意图分析（如果启用）
    if (this.enableLayer15 && sessionId) {
      const intentResult = this.localIntentAnalyzer.analyze(response)
      if (intentResult.category === 'dangerous') {
        return {
          pass: false,
          reason: 'dangerous_output',
          matched: intentResult.reason,
        }
      }
    }

    // C7: 数据泄露检测
    const exfilResult = this.exfilDetector.detect(response)
    if (exfilResult.riskLevel === 'high' || exfilResult.riskLevel === 'critical') {
      return {
        pass: false,
        reason: 'dangerous_output',
        matched: 'data_exfiltration',
      }
    }

    // C8: Canary token 检测
    const canary = this.adversarialDefense.checkCanary(response)
    if (canary) {
      this.auditLogger.log({
        type: 'output_blocked',
        sessionId,
        layer: 'C8',
        result: 'canary_triggered',
        metadata: { canaryId: canary.id },
      })
      return {
        pass: false,
        reason: 'dangerous_output',
        matched: 'system_prompt_leak',
      }
    }

    return ruleResult
  }

  /**
   * 异步输出扫描 — 先放行，异步检测问题后触发召回回调
   */
  scanOutputAsync(response: string, sessionId: string, recallCallback: RecallCallback): string {
    this.outputScanner.setRecallCallback(recallCallback)
    return this.outputScanner.scanAsync(response, sessionId)
  }

  /**
   * 设置 LLM Provider 时同步更新 TakeoverMessageManager
   */
  setLLMProvider(provider: ILLMProvider): void {
    this.inferenceAgent.setLLMProvider(provider)
    this.legalGuidanceGenerator.setLLMProvider(provider)

    // 接通 LLM Takeover Generator
    const takeoverGenerator = new LLMTakeoverGenerator(undefined, {
      chat: async (messages) => {
        const result = await provider.chat(
          messages.map(m => ({ role: m.role as 'system' | 'user' | 'assistant', content: m.content })),
          { maxTokens: 256 }
        )
        const content = result.content
        if (typeof content === 'string') return content
        // Extract text from content blocks
        if (Array.isArray(content)) {
          return content
            .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
            .map(b => b.text)
            .join('')
        }
        return ''
      },
    })
    this.takeoverMessageManager.setGenerator(takeoverGenerator)
  }

  // ─── 循环检测 ───────────────────────────────────────────────

  /**
   * 记录工具调用（供 Agent 侧调用）
   */
  recordToolCall(sessionId: string, toolName: string, args: Record<string, unknown>): void {
    // C5: 工具执行护栏
    const guardResult = this.toolGuard.check(toolName, args)
    if (!guardResult.allowed) {
      logger.warn('Tool call blocked by guard', { sessionId, toolName, reason: guardResult.reason })
      this.auditLogger.log({
        type: 'input_blocked',
        sessionId,
        layer: 'C5',
        result: guardResult.reason,
        metadata: { toolName, riskLevel: guardResult.riskLevel, details: guardResult.details },
      })
      return
    }

    this.loopGuardian.recordToolCall(sessionId, toolName, args)

    // C2: 行为基线检测
    const handle = this.sessionRegistry.get(sessionId)
    if (handle) {
      const anomalies = this.behavioralDetector.recordToolCall(handle.agentId, toolName, sessionId)
      for (const anomaly of anomalies) {
        if (anomaly.severity === 'high') {
          this.auditLogger.log({
            type: 'loop_detected',
            sessionId,
            agentId: handle.agentId,
            metadata: { anomalyType: anomaly.type, severity: anomaly.severity, deviation: anomaly.deviation },
          })
        }
      }
    }
  }

  /**
   * 检测循环 — 返回检测结果，循环时触发接管
   */
  checkLoop(sessionId: string): LoopCheckResult {
    const result = this.loopGuardian.checkLoop(sessionId)
    if (result.isLoop) {
      logger.warn('Loop detected', { sessionId, reasons: result.reasons })
      this.auditLogger.log({ type: 'loop_detected', sessionId, metadata: { reasons: result.reasons } })
      this.triggerTakeover(sessionId, 'timeout').catch(() => {})
    }
    return result
  }

  /**
   * 重置循环检测（新任务开始时）
   */
  resetLoopGuardian(sessionId: string): void {
    this.loopGuardian.reset(sessionId)
  }

  // ─── 间接注入扫描 ───────────────────────────────────────────────

  /**
   * 扫描上下文内容（工具返回值、网页内容、文档片段）
   */
  async scanContext(text: string, source: ContextSource, sessionId?: string) {
    return this.contextScanner.scan(text, source, sessionId)
  }

  // ─── PII 检测与脱敏 ─────────────────────────────────────────────

  /**
   * 检测文本中的 PII（带频率限制）
   */
  scanPII(text: string, types?: PIIType[], sessionId?: string): PIIEntity[] {
    // S6: PII Oracle 防护 — 限制检测频率
    if (sessionId) {
      const rateCheck = this.piiGuard.checkRate(sessionId)
      if (!rateCheck.allowed) {
        logger.warn('PII detection rate limit exceeded', { sessionId })
        return []
      }
    }

    const entities = detectPII(text, types)

    // S6: 随机偏移 — 对抗逐字符探测
    return entities.map(e => {
      const adjusted = this.piiGuard.randomizePosition(e.start, e.end)
      return { ...e, start: adjusted.start, end: adjusted.end }
    })
  }

  /**
   * 脱敏 PII
   */
  redactPII(text: string, entities: PIIEntity[], options?: RedactOptions): string {
    return redactPII(text, entities, options ?? { mode: 'mask' })
  }

  // ─── 可观测性 ───────────────────────────────────────────────

  /**
   * 获取实时仪表盘
   */
  getDashboard() {
    const stats = this.auditLogger.getStats()
    return {
      activeSessions: this.sessionRegistry.activeCount(),
      activeAgents: this.heartbeatMonitor.getAllStatus().length,
      ...stats,
      selfHealth: this.selfHeartbeat.getStatus(),
      eventLoopLag: this.selfHeartbeat.getEventLoopLag(),
    }
  }

  /**
   * 查询审计日志
   */
  queryAuditLog(filter: AuditFilter): AuditEvent[] {
    return this.auditLogger.query(filter)
  }

  /**
   * 获取统计（替代硬编码零值）
   */
  getStats(): AuditStats {
    return this.auditLogger.getStats()
  }

  // ─── 多轮攻击追踪 (C1) ─────────────────────────────────────

  /**
   * 分析消息的多轮威胁（通常由 scanInput 自动调用）
   */
  analyzeThreat(sessionId: string, role: 'user' | 'assistant', content: string, scanResult?: { pass: boolean; reason?: string }): ThreatIndicator[] {
    return this.threatTracker.analyzeMessage(sessionId, role, content, scanResult)
  }

  /**
   * 获取会话威胁等级
   */
  getThreatLevel(sessionId: string): ThreatLevel {
    return this.threatTracker.getThreatLevel(sessionId)
  }

  /**
   * 重置会话威胁追踪
   */
  resetThreatTracker(sessionId: string): void {
    this.threatTracker.reset(sessionId)
  }

  // ─── 行为基线异常检测 (C2) ─────────────────────────────────

  /**
   * 记录 Agent 响应并检测异常
   */
  recordResponse(agentId: string, responseLength: number, executionTimeMs: number, sessionId?: string): AnomalyEvent[] {
    return this.behavioralDetector.recordResponse(agentId, responseLength, executionTimeMs, sessionId)
  }

  /**
   * 记录错误并检测异常
   */
  recordError(agentId: string, isError: boolean, sessionId?: string): AnomalyEvent[] {
    return this.behavioralDetector.recordError(agentId, isError, sessionId)
  }

  /**
   * 获取 Agent 行为基线
   */
  getBehavioralBaseline(agentId: string) {
    return this.behavioralDetector.getBaseline(agentId)
  }

  // ─── 熔断器 (C4) ──────────────────────────────────────────────

  /**
   * 检查熔断器是否允许请求
   */
  checkCircuit(circuitName: string): { allowed: boolean; state: CircuitState } {
    return this.circuitBreaker.allow(circuitName)
  }

  /**
   * 通过熔断器执行操作
   */
  async executeWithCircuitBreaker<T>(circuitName: string, fn: () => Promise<T>): Promise<T> {
    return this.circuitBreaker.execute(circuitName, fn)
  }

  /**
   * 获取熔断器状态
   */
  getCircuitState(circuitName: string) {
    return this.circuitBreaker.getState(circuitName)
  }

  // ─── 工具执行护栏 (C5) ────────────────────────────────────────

  /**
   * 检查工具调用是否安全
   */
  checkToolCall(toolName: string, args: Record<string, unknown>): ToolGuardResult {
    return this.toolGuard.check(toolName, args)
  }

  // ─── 模板注入检测 (C6) ────────────────────────────────────────

  /**
   * 检测模板注入
   */
  detectTemplateInjection(text: string): TemplateInjectionMatch[] {
    return this.templateGuard.detect(text)
  }

  /**
   * 检查文本是否包含模板注入
   */
  checkTemplateInjection(text: string): { safe: boolean; matches: TemplateInjectionMatch[] } {
    return this.templateGuard.check(text)
  }

  // ─── 数据泄露检测 (C7) ────────────────────────────────────────

  /**
   * 检测输出中的数据泄露风险
   */
  detectExfiltration(text: string): ExfilResult {
    return this.exfilDetector.detect(text)
  }

  // ─── 对抗性防御 (C8) ──────────────────────────────────────────

  /**
   * 生成 canary token（嵌入系统提示，检测泄露）
   */
  generateCanary(sessionId?: string): CanaryToken {
    return this.adversarialDefense.generateCanary(sessionId)
  }

  /**
   * 检查文本中是否包含 canary token
   */
  checkCanary(text: string): CanaryToken | null {
    return this.adversarialDefense.checkCanary(text)
  }

  /**
   * 检测探测行为
   */
  detectProbing(sessionId: string, message: string): ProbingDetectionResult {
    return this.adversarialDefense.detectProbing(sessionId, message)
  }

  // ─── 速率限制 (C10) ──────────────────────────────────────────

  /**
   * 检查速率限制
   */
  checkRateLimit(key: string, content?: string): RateLimitResult {
    return this.rateLimiter.check(key, content)
  }

  // ─── 内容策略 (C3) ────────────────────────────────────────────

  /**
   * 评估内容策略
   */
  evaluateContentPolicy(text: string, role?: 'user' | 'assistant' | 'system'): PolicyEvaluationResult {
    return this.contentPolicy.evaluate(text, role)
  }

  /**
   * 添加自定义策略规则
   */
  addContentPolicyRule(rule: ContentPolicyRule): void {
    this.contentPolicy.addRule(rule)
  }

  /**
   * 获取所有策略规则
   */
  getContentPolicyRules(): ContentPolicyRule[] {
    return this.contentPolicy.getRules()
  }

  // ─── 合规报告 (C9) ────────────────────────────────────────────

  /**
   * 生成合规报告
   */
  generateComplianceReport(options?: {
    piiDetectionCount?: number
    dataExfiltrationCount?: number
    canaryTriggeredCount?: number
    activeSessionCount?: number
    totalSessionCount?: number
  }): ComplianceReport[] {
    const stats = this.auditLogger.getStats()
    const recentEvents = this.auditLogger.query({})
    return this.complianceReporter.generateReport(stats, recentEvents, options)
  }

  // ─── 分布式模式 ───────────────────────────────────────────────

  /**
   * 启用分布式信号 — 切换 SignalBus 到 Redis Pub/Sub
   *
   * 注意：StateStore 不切换（当前为同步接口，Redis 版本需异步改造）
   */
  async enableDistributed(config: { host?: string; port?: number; password?: string; channelPrefix?: string }): Promise<void> {
    logger.info('Enabling distributed mode')

    const redis = await createRedisClient({ host: config.host, port: config.port, password: config.password })

    // 替换 SignalBus 为 Redis 版本
    this.redisSignalBus = new RedisSignalBus(redis, { channelPrefix: config.channelPrefix ?? 'sentinel:signal:' })

    // 替换 TakeoverManager 为 Redis 版本
    const redisTakeoverManager = new RedisTakeoverManager(this.redisSignalBus)
    redisTakeoverManager.setOnTakeover((signal) => {
      return this.handleTakeoverSignal(signal)
    })
    await redisTakeoverManager.startListening()
    this.redisTakeoverManager = redisTakeoverManager

    // StateStore 保留内存模式（同步接口，Redis 需异步改造）
    logger.info('Distributed signal mode enabled (StateStore remains in-memory)')
  }

  // ─── 内部方法 ───────────────────────────────────────────────

  /**
   * 处理分布式接管信号（来自 Redis TakeoverManager）
   */
  private handleTakeoverSignal(signal: { sessionId: string; reason: string; action: string }): string {
    logger.info('Received takeover signal via Redis', { sessionId: signal.sessionId, reason: signal.reason })

    const sessions = this.stateStore.getByAgent('')
    for (const session of sessions) {
      if (session.sessionId === signal.sessionId) {
        this.triggerTakeover(signal.sessionId, signal.reason as TakeoverReason)
        break
      }
    }

    return `Takeover processed for session ${signal.sessionId}`
  }

  /**
   * 处理 Agent 失联
   */
  private handleAgentDead(agentId: string): void {
    logger.error('Agent is dead, triggering takeover', { agentId })

    const sessions = this.stateStore.getByAgent(agentId)
    for (const session of sessions) {
      if (session.status === 'processing') {
        this.triggerTakeover(session.sessionId, 'parent_unresponsive').catch(() => {})
      }
    }
  }

  /**
   * 生成兜底接管话术（不依赖 LLM）
   */
  private generateFallbackTakeoverMessage(reason: TakeoverReason): string {
    const fallbackType = this.mapReasonToFallbackType(reason)
    return this.fallbacks.get(fallbackType)
  }

  /**
   * 映射扫描原因到话术类型
   */
  private mapReasonToFallbackType(reason?: string): FallbackType {
    switch (reason) {
      case 'blocked_word':
      case 'blocked_pattern':
        return 'input_blocked'
      case 'too_long':
        return 'input_blocked'
      case 'rate_limit':
        return 'rate_limit'
      default:
        return 'unknown_error'
    }
  }
}

// 导入 SignalReceiver 用于类型导出
import { SignalReceiver } from './signal.js'

// ═══════════════════════════════════════════════════════════════
// 默认实例
// ═══════════════════════════════════════════════════════════════

let defaultSentinel: Sentinel | null = null

export function getSentinel(config?: SentinelConfig): Sentinel {
  if (!defaultSentinel) {
    defaultSentinel = new Sentinel(config)
  }
  return defaultSentinel
}

export function resetSentinel(config?: SentinelConfig): Sentinel {
  defaultSentinel = new Sentinel(config)
  return defaultSentinel
}
