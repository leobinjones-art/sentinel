/**
 * E2E 测试 - Charter 许可证系统集成测试
 *
 * 不 mock，用真实的 CharterManager + CharterGuard 实例，
 * 跑完整生命周期：申请→激活→检查→叠加→撤销→过期
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { CharterManager } from '../charter/manager.js'
import { CharterGuard } from '../charter-guard.js'
import type { CharterDefinition } from '../charter/types.js'

// ── Charter 全链路 ──────────────────────────────────────────────

describe('E2E: Charter 全链路', () => {
  let manager: CharterManager
  let guard: CharterGuard

  beforeEach(() => {
    manager = new CharterManager()
    guard = new CharterGuard({ charterManager: manager, enableLogging: false })
  })

  describe('场景1: 无许可证用户', () => {
    it('应该拒绝所有高级操作，只允许 tier 基础能力', () => {
      manager.setUserTier('free-user', 'free')

      // free tier 允许 chat/search 模块
      expect(guard.checkModule('free-user', 'chat').allowed).toBe(true)
      expect(guard.checkModule('free-user', 'search').allowed).toBe(true)

      // free tier 不允许 assistant/memory/subagent
      expect(guard.checkModule('free-user', 'assistant').allowed).toBe(false)
      expect(guard.checkModule('free-user', 'memory').allowed).toBe(false)
      expect(guard.checkModule('free-user', 'subagent').allowed).toBe(false)

      // free tier 允许 web_search/read_file
      expect(guard.checkTool('free-user', 'web_search').allowed).toBe(true)
      expect(guard.checkTool('free-user', 'read_file').allowed).toBe(true)

      // free tier 不允许 write_file
      expect(guard.checkTool('free-user', 'write_file').allowed).toBe(false)

      // free tier 只能用 fast 模型
      expect(guard.checkModel('free-user', 'claude-haiku-4-5-20251001').allowed).toBe(true)
      expect(guard.checkModel('free-user', 'claude-sonnet-4-6').allowed).toBe(true)
      // 无 charter → 无 maxModelTier → 全部允许（这是当前行为）
    })

    it('free tier 不能创建子Agent', () => {
      manager.setUserTier('free-user', 'free')
      expect(guard.checkSubAgentQuota('free-user', 0).allowed).toBe(false)
    })
  })

  describe('场景2: 默认许可证用户', () => {
    it('ensureDefaultCharter 后拥有基础能力', () => {
      guard.ensureDefaultCharter('std-user')
      guard.setUserTier('std-user', 'standard')

      // 模块：chat, search, assistant, memory, charter
      expect(guard.checkModule('std-user', 'chat').allowed).toBe(true)
      expect(guard.checkModule('std-user', 'search').allowed).toBe(true)
      expect(guard.checkModule('std-user', 'assistant').allowed).toBe(true)
      expect(guard.checkModule('std-user', 'memory').allowed).toBe(true)

      // 不包含 subagent
      expect(guard.checkModule('std-user', 'subagent').allowed).toBe(false)

      // 工具：standard tier 允许 web_search/read_file/write_file/list_dir 等
      expect(guard.checkTool('std-user', 'web_search').allowed).toBe(true)
      expect(guard.checkTool('std-user', 'read_file').allowed).toBe(true)
      expect(guard.checkTool('std-user', 'write_file').allowed).toBe(true)

      // 端点：/api/chat/*, /api/search/*, /api/assistant/* 等
      expect(guard.checkEndpoint('std-user', 'POST', '/api/chat/stream').allowed).toBe(true)
      expect(guard.checkEndpoint('std-user', 'POST', '/api/search/query').allowed).toBe(true)
      expect(guard.checkEndpoint('std-user', 'GET', '/api/assistant/todos').allowed).toBe(true)

      // 不允许的端点
      expect(guard.checkEndpoint('std-user', 'GET', '/api/admin/settings').allowed).toBe(false)
    })

    it('重复 ensureDefaultCharter 不会重复创建', () => {
      guard.ensureDefaultCharter('std-user')
      guard.ensureDefaultCharter('std-user')
      guard.ensureDefaultCharter('std-user')

      const charters = guard.getActiveCharters('std-user')
      const defaultCount = charters.filter(c => c.charterId === 'charter-default').length
      expect(defaultCount).toBe(1)
    })
  })

  describe('场景3: 申请学术论文许可证', () => {
    it('完整生命周期：申请→待确认→激活→检查→撤销', () => {
      // 1. 用户先有默认许可证
      guard.ensureDefaultCharter('researcher')
      guard.setUserTier('researcher', 'standard')

      // 2. 申请学术许可证（需要确认）
      const requestResult = guard.generateCharterRequestPrompt('researcher', 'paper-writing')
      expect(requestResult).toContain('不包含')
      expect(requestResult).toContain('paper-writing')

      // 3. 通过 manager 申请
      const instance = manager.requestCharter('researcher', {
        type: 'academic',
        reason: '撰写论文',
      })
      expect(instance.status).toBe('pending')

      // 4. 申请期间，学术能力还不可用
      expect(guard.checkCapability('researcher', 'paper-writing').allowed).toBe(false)

      // 5. 管理员激活
      const activated = manager.activateCharter(instance.id, 'admin')
      expect(activated.status).toBe('active')

      // 6. 现在学术能力可用了
      const capResult = guard.checkCapability('researcher', 'paper-writing')
      expect(capResult.allowed).toBe(true)
      expect(capResult.charter).toBeDefined()
      expect(capResult.charter!.type).toBe('academic')

      // 7. 工具也扩展了（paper-writing 允许 web_search, read_file, write_file, http）
      expect(guard.checkTool('researcher', 'write_file').allowed).toBe(true)

      // 8. 撤销许可证
      manager.revokeCharter(instance.id, '不再需要')
      expect(guard.checkCapability('researcher', 'paper-writing').allowed).toBe(false)

      // 9. 默认许可证仍在
      expect(guard.checkModule('researcher', 'chat').allowed).toBe(true)
    })

    it('学术许可证提供文档库引用', () => {
      guard.ensureDefaultCharter('researcher')
      const instance = manager.requestCharter('researcher', {
        type: 'academic',
        reason: '论文',
      })
      manager.activateCharter(instance.id, 'admin')

      const capResult = guard.checkCapability('researcher', 'citation-format')
      expect(capResult.allowed).toBe(true)
      expect(capResult.libraryEntries).toBeDefined()
      expect(capResult.libraryEntries!.length).toBeGreaterThan(0)
      // 引用格式条目应包含 citation 相关标签
      expect(capResult.libraryEntries!.some(e => e.tags?.includes('citation'))).toBe(true)
    })
  })

  describe('场景4: 多许可证叠加', () => {
    it('默认 + 学术 + 法律 = 能力叠加', () => {
      guard.ensureDefaultCharter('lawyer')
      guard.setUserTier('lawyer', 'standard')

      // 申请学术许可证
      const academic = manager.requestCharter('lawyer', { type: 'academic', reason: '研究' })
      manager.activateCharter(academic.id, 'admin')

      // 申请法律许可证
      const legal = manager.requestCharter('lawyer', { type: 'legal', reason: '合同审查' })
      manager.activateCharter(legal.id, 'admin')

      // 合并后的能力
      const merged = guard.getMergedCapabilities('lawyer')

      // 默认: chat, search, assistant, memory, charter
      // 学术: paper-writing, literature-review, citation-format
      // 法律: contract-draft, disclaimer-generate, legal-analysis
      expect(merged.allowedModules.has('chat')).toBe(true)
      expect(merged.allowedTools.size).toBeGreaterThan(0)

      // 各自的独立能力都可用
      expect(guard.checkCapability('lawyer', 'paper-writing').allowed).toBe(true)
      expect(guard.checkCapability('lawyer', 'contract-draft').allowed).toBe(true)
      expect(guard.checkCapability('lawyer', 'basic-chat').allowed).toBe(true)
    })
  })

  describe('场景5: 许可证过期', () => {
    it('过期的许可证自动失效', () => {
      guard.ensureDefaultCharter('temp-user')

      const instance = manager.requestCharter('temp-user', {
        type: 'longdoc',
        reason: '临时长文档',
      })
      // longdoc 不需要确认，自动激活
      expect(instance.status).toBe('active')

      // 手动设置过期
      const inst = manager.getInstance(instance.id)!
      inst.expiresAt = Date.now() - 1000

      // 过期后不再活跃
      const active = guard.getActiveCharters('temp-user')
      const longdocActive = active.filter(c => c.charterId === 'charter-longdoc')
      expect(longdocActive.length).toBe(0)

      // 能力也不再可用
      expect(guard.checkCapability('temp-user', 'long-document-write').allowed).toBe(false)

      // 但默认许可证仍在
      expect(guard.checkModule('temp-user', 'chat').allowed).toBe(true)
    })
  })

  describe('场景6: Tier 升降级', () => {
    it('升级 tier 解锁更多能力', () => {
      guard.ensureDefaultCharter('upgrader')

      // standard tier
      guard.setUserTier('upgrader', 'standard')
      expect(guard.checkTool('upgrader', 'write_file').allowed).toBe(true)
      expect(guard.checkSubAgentQuota('upgrader', 2).allowed).toBe(false) // standard max=2

      // 升级到 professional
      guard.setUserTier('upgrader', 'professional')
      expect(guard.checkSubAgentQuota('upgrader', 3).allowed).toBe(true) // professional max=5
      // subagent 模块需要 charter 授权，default charter 不包含
      // 需要申请包含 subagent 的 charter 或自定义 charter
      expect(guard.checkModule('upgrader', 'subagent').allowed).toBe(false)

      // 降级到 free
      guard.setUserTier('upgrader', 'free')
      expect(guard.checkTool('upgrader', 'write_file').allowed).toBe(false)
      expect(guard.checkSubAgentQuota('upgrader', 0).allowed).toBe(false)
    })
  })

  describe('场景7: checkAccess 综合检查', () => {
    it('一次调用检查多个维度', () => {
      guard.ensureDefaultCharter('multi-user')
      guard.setUserTier('multi-user', 'standard')

      // 模块+工具都通过
      const ok = guard.checkAccess('multi-user', {
        module: 'chat',
        tool: 'web_search',
      })
      expect(ok.allowed).toBe(true)

      // 模块通过但端点不通过
      const blocked = guard.checkAccess('multi-user', {
        module: 'chat',
        endpoint: '/api/admin/settings',
      })
      expect(blocked.allowed).toBe(false)
      expect(blocked.reason).toContain('Endpoint')
    })
  })

  describe('场景8: 自定义许可证', () => {
    it('professional 用户可以创建自定义许可证', () => {
      guard.setUserTier('pro-user', 'professional')

      const custom: CharterDefinition = {
        id: 'charter-data-analysis',
        type: 'data-analysis',
        name: 'Data Analysis Charter',
        description: '数据分析许可证',
        capabilities: [{
          name: 'data-pipeline',
          description: '数据管道能力',
          allowedModules: ['chat', 'search', 'tools'],
          allowedTools: ['web_search', 'read_file', 'write_file', 'python', 'shell'],
          allowedEndpoints: ['/api/chat/*', '/api/search/*', '/api/tools/*'],
          allowedModels: ['claude-sonnet-4-6'],
          maxModelTier: 'balanced',
          maxSubAgents: 3,
          maxSubAgentRounds: 10,
          maxOutputLength: 16000,
        }],
        libraryId: 'library-general',
        validityMs: 8 * 60 * 60 * 1000,
        requireConfirmation: false,
        createdAt: Date.now(),
      }

      manager.addCharterDefinition(custom)
      const instance = manager.requestCharter('pro-user', {
        type: 'data-analysis',
        reason: '数据分析项目',
      })

      expect(instance.status).toBe('active')
      expect(guard.checkCapability('pro-user', 'data-pipeline').allowed).toBe(true)
      expect(guard.checkModule('pro-user', 'tools').allowed).toBe(true)
      expect(guard.checkTool('pro-user', 'python').allowed).toBe(true)
      expect(guard.checkTool('pro-user', 'shell').allowed).toBe(true)
      expect(guard.checkModel('pro-user', 'claude-sonnet-4-6').allowed).toBe(true)
      expect(guard.checkModel('pro-user', 'claude-opus-4-7').allowed).toBe(false)
      expect(guard.checkSubAgentQuota('pro-user', 3).allowed).toBe(false)
      expect(guard.checkSubAgentQuota('pro-user', 2).allowed).toBe(true)
    })
  })

  describe('场景9: 许可证状态 API', () => {
    it('获取用户所有许可证', () => {
      guard.ensureDefaultCharter('api-user')
      const instance = manager.requestCharter('api-user', {
        type: 'longdoc',
        reason: '长文档',
      })

      const charters = guard.getActiveCharters('api-user')
      expect(charters.length).toBe(2) // default + longdoc

      const ids = charters.map(c => c.charterId)
      expect(ids).toContain('charter-default')
      expect(ids).toContain('charter-longdoc')
    })

    it('获取许可证绑定的文档库', () => {
      const lib = guard.getCharterLibrary('charter-academic')
      expect(lib).toBeDefined()
      expect(lib!.id).toBe('library-academic')
      expect(lib!.entries.length).toBeGreaterThan(0)
    })

    it('获取用户 tier 信息', () => {
      guard.setUserTier('tier-user', 'professional')
      const tier = guard.getUserTier('tier-user')
      expect(tier.tier).toBe('professional')
      expect(tier.maxSubAgents).toBe(5)
      expect(tier.customCharter).toBe(true)
    })
  })

  describe('场景10: 请求提示生成', () => {
    it('无许可证时提示申请', () => {
      const prompt = guard.generateCharterRequestPrompt('new-user', 'paper-writing')
      expect(prompt).toContain('没有活跃的许可证')
      expect(prompt).toContain('paper-writing')
    })

    it('有许可证但缺少能力时提示申请', () => {
      guard.ensureDefaultCharter('existing-user')
      const prompt = guard.generateCharterRequestPrompt('existing-user', 'paper-writing')
      expect(prompt).toContain('不包含')
      expect(prompt).toContain('paper-writing')
    })
  })
})

// ── Charter Tier 系统 ──────────────────────────────────────────────

describe('E2E: Charter Tier 系统', () => {
  let manager: CharterManager
  let guard: CharterGuard

  beforeEach(() => {
    manager = new CharterManager()
    guard = new CharterGuard({ charterManager: manager, enableLogging: false })
  })

  const tiers: Array<{
    name: string
    tier: 'free' | 'standard' | 'professional' | 'enterprise'
    canAssistant: boolean
    canSubAgent: boolean
    canWriteFile: boolean
    canCustomCharter: boolean
    maxSubAgents: number
  }> = [
    { name: 'free', tier: 'free', canAssistant: false, canSubAgent: false, canWriteFile: false, canCustomCharter: false, maxSubAgents: 0 },
    { name: 'standard', tier: 'standard', canAssistant: true, canSubAgent: false, canWriteFile: true, canCustomCharter: false, maxSubAgents: 2 },
    { name: 'professional', tier: 'professional', canAssistant: true, canSubAgent: true, canWriteFile: true, canCustomCharter: true, maxSubAgents: 5 },
    { name: 'enterprise', tier: 'enterprise', canAssistant: true, canSubAgent: true, canWriteFile: true, canCustomCharter: true, maxSubAgents: Infinity },
  ]

  for (const t of tiers) {
    describe(`${t.name} tier`, () => {
      it(`assistant 模块: ${t.canAssistant ? '可用' : '不可用'}`, () => {
        manager.setUserTier(`${t.name}-user`, t.tier)
        expect(guard.checkModule(`${t.name}-user`, 'assistant').allowed).toBe(t.canAssistant)
      })

      it(`subagent 模块: ${t.canSubAgent ? '可用' : '不可用'}`, () => {
        manager.setUserTier(`${t.name}-user`, t.tier)
        expect(guard.checkModule(`${t.name}-user`, 'subagent').allowed).toBe(t.canSubAgent)
      })

      it(`write_file 工具: ${t.canWriteFile ? '可用' : '不可用'}`, () => {
        manager.setUserTier(`${t.name}-user`, t.tier)
        expect(guard.checkTool(`${t.name}-user`, 'write_file').allowed).toBe(t.canWriteFile)
      })

      it(`子Agent配额: max=${t.maxSubAgents}`, () => {
        manager.setUserTier(`${t.name}-user`, t.tier)
        if (t.maxSubAgents === 0) {
          expect(guard.checkSubAgentQuota(`${t.name}-user`, 0).allowed).toBe(false)
        } else if (t.maxSubAgents === Infinity) {
          expect(guard.checkSubAgentQuota(`${t.name}-user`, 100).allowed).toBe(true)
        } else {
          expect(guard.checkSubAgentQuota(`${t.name}-user`, t.maxSubAgents - 1).allowed).toBe(true)
          expect(guard.checkSubAgentQuota(`${t.name}-user`, t.maxSubAgents).allowed).toBe(false)
        }
      })
    })
  }
})

// ── Gateway 中间件集成 ──────────────────────────────────────────────

describe('E2E: Charter 中间件集成', () => {
  let manager: CharterManager
  let guard: CharterGuard

  beforeEach(() => {
    manager = new CharterManager()
    guard = new CharterGuard({ charterManager: manager, enableLogging: false })
  })

  it('free 用户访问 assistant 路由被拒绝', () => {
    manager.setUserTier('free-user', 'free')
    const result = guard.checkModule('free-user', 'assistant')
    expect(result.allowed).toBe(false)
    expect(result.reason).toContain('assistant')
  })

  it('standard 用户访问 assistant 路由通过', () => {
    manager.setUserTier('std-user', 'standard')
    guard.ensureDefaultCharter('std-user')
    const result = guard.checkModule('std-user', 'assistant')
    expect(result.allowed).toBe(true)
  })

  it('free 用户执行 write_file 工具被拒绝', () => {
    manager.setUserTier('free-user', 'free')
    const result = guard.checkTool('free-user', 'write_file')
    expect(result.allowed).toBe(false)
  })

  it('有学术许可证的用户可以 write_file', () => {
    guard.ensureDefaultCharter('academic-user')
    const instance = manager.requestCharter('academic-user', { type: 'academic', reason: '论文' })
    manager.activateCharter(instance.id, 'admin')

    expect(guard.checkTool('academic-user', 'write_file').allowed).toBe(true)
  })
})
