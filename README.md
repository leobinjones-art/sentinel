# Sentinel

AI 安全哨兵 — 独立于 Agent 框架的全程监管安全守护系统。

基于第一性原理设计：**可见性 × 判断力 × 干预权**，三者缺一不可。

## 核心架构

```
输入 → [C10 限流] → [C8 探测检测] → [C3 内容策略] → [C6 模板注入] → [L1 规则引擎] → [L1.5 意图分析] → [L2 推理代理] → [L3 合法指引] → Agent
Agent → [L1 输出扫描] → [L1.5 输出意图] → [C7 泄露检测] → [C8 Canary] → 输出
```

## 能力矩阵

### 第一层：可见性

| 能力 | 模块 | 说明 |
|------|------|------|
| 输入/输出/上下文扫描 | RuleEngine, ContextScanner | 4 层防御管线 |
| 多轮攻击追踪 | SessionThreatTracker | 信任注入/主题漂移/边界试探/累积攻击 |
| 行为基线 | BehavioralBaselineDetector | 工具调用/响应/执行时间/错误率异常 |
| 内容策略 | ContentPolicyEngine | 禁止话题/语气/自定义规则 |
| 心跳监控 | HeartbeatMonitor, SentinelSelfHeartbeat | Agent 存活检测 + 自检 |
| 审计日志 | AuditLogger | 结构化事件 + 统计 + 查询 + 仪表盘 |

### 第二层：判断力

| 能力 | 模块 | 说明 |
|------|------|------|
| 规则引擎 | RuleEngine (Aho-Corasick) | O(N+M) 敏感词 + 正则 + 长度 + 限流 |
| 意图分析 | LocalIntentAnalyzer | 快速分类，减少 LLM 调用 |
| 推理代理 | InferenceAgent | LLM 语义分析 |
| 法律指引 | LegalGuidanceGenerator | 法域感知的引导生成 |
| 循环检测 | LoopGuardian | 重复/无进展/步数上限/输出膨胀 |
| 编码归一化 | EncodingNormalizer | Base64/Unicode/HTML/ROT13/Hex |
| PII 检测 | PIIScanner | CN 身份证/手机号/邮箱/信用卡/姓名/地址 |
| 数据泄露 | ExfiltrationDetector | PII 密度/聚类/配置模式/凭证 |
| 模板注入 | TemplateInjectionGuard | {{ }}/${ }/<% %>/{% %}/$( ) |
| 工具护栏 | ToolGuard | 路径穿越/命令注入/敏感路径/内网 IP |

### 第三层：干预权

| 能力 | 模块 | 说明 |
|------|------|------|
| 接管 | triggerTakeover | AbortController + 状态封锁 + 信号广播 |
| 熔断器 | CircuitBreaker | closed → open → half_open 状态机 |
| 限流 | EnhancedRateLimiter | 令牌桶 + 语义去重 + 突发检测 |
| 对抗防御 | AdversarialDefense | Canary token / 探测检测 / 随机化 |

### 自身安全

| 能力 | 模块 | 说明 |
|------|------|------|
| 信号认证 | SentinelAuth | 签名验证 + agentId 白名单 |
| 权限控制 | SentinelPermissionGuard | stop/takeover 需授权 token |
| 并发锁 | TakeoverLock | 同一 session 接管互斥 |
| 编码防护 | EncodingGuard | 输入大小/密度/解码输出限制 |
| PII Oracle | PIIGuard | 检测限频 + 位置随机偏移 |

### 合规

| 框架 | 覆盖条款 |
|------|----------|
| GDPR | Art. 13/14 透明性, Art. 22 自动化决策, Art. 25 隐私设计, Art. 32 安全, Art. 33/34 泄露通知 |
| EU AI Act | Art. 9 风险管理, Art. 10 数据治理, Art. 13 透明性, Art. 14 人工监督, Art. 15 鲁棒性 |
| 中国个人信息保护法 | 第 24 条 自动化决策, 第 51 条 泄露通知, PII 检测脱敏 |
| 深度合成管理规定 | 第 7 条 标识, 第 10 条 真实性, 第 12 条 用户权益 |

## 快速开始

```bash
npm install
npm run build
npm test
```

## 使用示例

```typescript
import { Sentinel } from '@colomind/sentinel'

const sentinel = new Sentinel({
  authConfig: { sharedSecret: 'your-secret', allowedAgentIds: new Set(['agent-1']) },
  permissionTokens: ['admin-token'],
  llmProvider: yourLLMProvider,
})

sentinel.start()

// 统一会话生命周期
const session = sentinel.startSession('s1', 'agent-1', {
  abortController: new AbortController(),
  initialMessage: '用户问题',
})

// 输入扫描 — 自动经过 C10→C8→C3→C6→L1→L1.5 管线
const inputResult = sentinel.scanInput(userMessage, 's1')
if (!inputResult.pass) {
  // 被拦截
  return
}

// 工具调用 — 自动经过 C5 工具护栏 + C2 行为基线
sentinel.recordToolCall('s1', 'read_file', { path: '/data/file.txt' })

// 输出扫描 — 自动经过 L1→L1.5→C7→C8 管线
const outputResult = sentinel.scanOutput(response, 's1')

// 循环检测
const loopResult = sentinel.checkLoop('s1')

// 结束会话
sentinel.endSession('s1')

// 合规报告
const reports = sentinel.generateComplianceReport()

// 生成 Canary token（嵌入系统提示，检测泄露）
const canary = sentinel.generateCanary('s1')
// 在系统提示中加入 canary.token

// 安全停止
sentinel.stop('admin-token')
```

## Charter 许可证系统

内置 Charter 许可证守护，为 Agent 提供能力边界控制：

- 多层级许可证（Academic/Legal/LongDoc/Default）
- 工具白名单、上下文窗口、并发会话限制
- 可扩展的许可证定义和文档库

## 项目结构

```
packages/sentinel/
├── src/
│   ├── index.ts              # 主类 Sentinel + 所有导出
│   ├── rule-engine.ts        # L1 Aho-Corasick 规则引擎
│   ├── local-intent-analyzer.ts  # L1.5 意图分析
│   ├── inference-agent.ts    # L2 推理代理
│   ├── legal-guidance.ts     # L3 合法指引
│   ├── security.ts           # S1-S6 安全加固
│   ├── threat-tracker.ts     # C1 多轮攻击追踪
│   ├── behavioral-baseline.ts # C2 行为基线
│   ├── circuit-breaker.ts    # C4 熔断器
│   ├── tool-guard.ts         # C5 工具护栏
│   ├── template-injection.ts # C6 模板注入
│   ├── exfiltration-detector.ts # C7 数据泄露
│   ├── adversarial-defense.ts # C8 对抗防御
│   ├── content-policy.ts     # C3 内容策略
│   ├── compliance-reporter.ts # C9 合规报告
│   ├── rate-limiter.ts       # C10 限流
│   ├── session-manager.ts    # 会话生命周期
│   ├── loop-guardian.ts      # 循环检测
│   ├── audit-logger.ts       # 审计日志
│   ├── encoding-normalizer.ts # 编码归一化
│   ├── pii-scanner.ts        # PII 检测脱敏
│   ├── context-scanner.ts    # 间接注入扫描
│   ├── output-scanner.ts     # 异步输出扫描
│   ├── heartbeat.ts          # 心跳协议
│   ├── signal.ts             # 接管信号
│   ├── state.ts              # 状态同步
│   ├── timeout-monitor.ts    # 超时监控
│   ├── llm-takeover.ts       # LLM 接管消息
│   ├── charter/              # Charter 许可证系统
│   └── __tests__/            # 744 个测试
```

## License

AGPL-3.0
