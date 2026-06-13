# @colomind/sentinel

AI 安全守护 + 许可证管控系统。独立于任何 Agent 框架，为 AI 应用提供多层安全防御和能力边界控制。

## 核心能力

### 安全防御（四层管线）

| 层级 | 组件 | 延迟 | 说明 |
|------|------|------|------|
| Layer 1 | RuleEngine | <1ms | Trie 规则引擎，关键词/正则匹配，不可绕过 |
| Layer 1.5 | LocalIntentAnalyzer | <50ms | 本地意图分类器，减少 LLM 调用 |
| Layer 2 | InferenceAgent | ~500ms | LLM 语义推理，意图分析与场景判定 |
| Layer 3 | LegalGuidanceGenerator | ~500ms | 合法指引生成，基于法域知识库 |

### 许可证系统（Charter）

- **能力边界控制**：模块/端点/工具/模型/子Agent 配额
- **四级 Tier**：free → standard → professional → enterprise
- **文档库绑定**：每个 Charter 绑定 DocumentLibrary，防止幻觉
- **能力叠加**：多 Charter 合并，disallow 优先于 allow
- **内置 Charter**：academic、legal、longdoc、default
- **社区扩展**：JSON Schema 验证 + 加载/导出工具

### 运行时守护

- **心跳监控**：Agent 健康检测，失联自动触发接管
- **会话超时**：normal → warning → prompt → takeover 阶梯升级
- **异常接管**：TakeoverSignal 协议，LLM 生成接管话术
- **输出扫描**：异步输出安全检查
- **自身心跳**：事件循环 lag 检测，自检降级/失联判定

### 分布式扩展

- Redis 共享状态（RedisStateStore）
- Redis Pub/Sub 信号总线（RedisSignalBus）
- 多实例 Sentinel 协同

## 安装

```bash
npm install @colomind/sentinel
```

## 快速开始

### 基础安全扫描

```typescript
import { Sentinel } from '@colomind/sentinel'

const sentinel = new Sentinel()
sentinel.start()

// 输入扫描（同步，<1ms）
const result = sentinel.scanInput('用户输入', 'session-1')
if (!result.pass) {
  console.log('Blocked:', result.reason)
}

// 完整四层扫描（异步）
const fullResult = await sentinel.fullScan('用户输入', 'session-1')
if (!fullResult.pass) {
  console.log('Response:', fullResult.response)
}

sentinel.stop()
```

### 启用 LLM 推理（Layer 2/3）

```typescript
import { Sentinel } from '@colomind/sentinel'

// 实现 ILLMProvider 接口
const sentinel = new Sentinel({
  llmProvider: myLLMProvider,
  inferenceModel: 'claude-sonnet-4-6',
  enableLayer15: true,
})
```

### 许可证管控

```typescript
import { CharterManager, CharterGuard } from '@colomind/sentinel'

const manager = new CharterManager()
const guard = new CharterGuard({ charterManager: manager })

// 设置用户等级
guard.setUserTier('user-1', 'standard')

// 确保用户有 default charter
guard.ensureDefaultCharter('user-1')

// 检查模块权限
const moduleCheck = guard.checkModule('user-1', 'assistant')
if (!moduleCheck.allowed) {
  console.log('Denied:', moduleCheck.reason)
}

// 检查工具权限
const toolCheck = guard.checkTool('user-1', 'write_file')

// 检查模型权限
const modelCheck = guard.checkModel('user-1', 'claude-opus-4-7')

// 获取合并后的能力集
const caps = guard.getMergedCapabilities('user-1')
```

### 心跳监控与接管

```typescript
// 注册 Agent 心跳
sentinel.receiveHeartbeat({ agentId: 'agent-1', status: 'healthy', timestamp: Date.now() })

// 启动会话超时监控
sentinel.startSessionTimeout('session-1', 'agent-1')

// 更新会话活动
sentinel.touchSession('session-1')

// 结束监控
sentinel.endSessionTimeout('session-1')

// 触发接管
sentinel.triggerTakeover('session-1', 'timeout')
```

### 社区 Charter 扩展

```typescript
import { loadCharter, loadLibrary, validateCharterDefinition } from '@colomind/sentinel'

// 验证自定义 Charter
const result = validateCharterDefinition(myCustomCharter)
if (!result.valid) {
  console.log('Errors:', result.errors)
}

// 加载到全局 CharterManager
loadCharter(myCustomCharter)
loadLibrary(myCustomLibrary)
```

## API 参考

### 安全层

| 导出 | 说明 |
|------|------|
| `Sentinel` | 安全守护主类 |
| `RuleEngine` | Layer 1 规则引擎 |
| `InferenceAgent` | Layer 2 推理代理 |
| `LegalGuidanceGenerator` | Layer 3 合法指引 |
| `LegalKnowledgeBase` | 法域知识库 |
| `LocalIntentAnalyzer` | Layer 1.5 本地意图分析 |
| `OutputScanner` | 异步输出扫描 |
| `HeartbeatMonitor` / `HeartbeatSender` | 心跳协议 |
| `SessionTimeoutMonitor` | 会话超时监控 |
| `TakeoverManager` / `SignalBus` | 接管信号协议 |
| `LLMTakeoverGenerator` | LLM 接管话术生成 |

### 许可证层

| 导出 | 说明 |
|------|------|
| `CharterManager` | 许可证生命周期管理 |
| `CharterGuard` | 许可证守护（委托 CharterManager + 日志） |
| `TIER_DEFINITIONS` | 四级 Tier 定义 |
| `BUILTIN_CHARTERS` | 内置许可证 |
| `BUILTIN_LIBRARIES` | 内置文档库 |
| `validateCharterDefinition` | Charter Schema 验证 |
| `loadCharter` / `loadLibrary` | 动态加载 |

### 自定义类型

| 类型 | 说明 |
|------|------|
| `ILLMProvider` | LLM Provider 接口（独立于 @colomind/types） |
| `ILLMResponse` | LLM Response 接口 |
| `ILLMMessage` / `ILLMOptions` | LLM 消息/选项 |
| Watch types | Apple Watch 推送通知类型 |

## 项目结构

```
sentinel/
  packages/
    sentinel/
      src/
        charter/           ← 许可证系统
          charters/        ← 内置 Charter 定义
          libraries/       ← 内置文档库
          types.ts         ← Charter 类型
          manager.ts       ← CharterManager
          tiers.ts         ← Tier 定义
          extension.ts     ← 社区扩展
        types/             ← 自定义类型（独立于外部依赖）
          llm.ts
          watch.ts
          onnxruntime.d.ts
        rule-engine.ts     ← Layer 1
        local-intent-analyzer.ts  ← Layer 1.5
        inference-agent.ts ← Layer 2
        legal-guidance.ts  ← Layer 3
        legal-knowledge.ts ← 法域知识库
        charter-guard.ts   ← Charter 守护
        heartbeat.ts       ← 心跳协议
        signal.ts          ← 接管信号
        timeout-monitor.ts ← 会话超时
        output-scanner.ts  ← 输出扫描
        index.ts           ← 统一导出
      community/           ← 社区 Charter 模板
      package.json
  package.json
```

## 开发

```bash
npm install
npm run build
npm test
```

## 独立使用

Sentinel 不依赖任何 Agent 框架。在 ColoMind 中通过 `file:` 引用集成，也可直接 `npm install @colomind/sentinel` 作为独立安全中间件使用。

只需实现 `ILLMProvider` 接口即可接入任意 LLM 提供商：

```typescript
import type { ILLMProvider, ILLMMessage, ILLMResponse } from '@colomind/sentinel'

class MyProvider implements ILLMProvider {
  name = 'my-provider'
  async chat(messages: ILLMMessage[], options?) { /* ... */ }
  async *chatStream(messages: ILLMMessage[], options?) { /* ... */ }
}
```

## License

AGPL-3.0
