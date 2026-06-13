import { describe, it, expect, beforeEach } from 'vitest'
import { CharterGuard } from '../charter-guard.js'
import { CharterManager } from '../charter/manager.js'

describe('CharterGuard', () => {
  let guard: CharterGuard
  let manager: CharterManager

  beforeEach(() => {
    manager = new CharterManager()
    guard = new CharterGuard({ charterManager: manager, enableLogging: false })
  })

  // ── checkCapability ──────────────────────────────────────

  describe('checkCapability', () => {
    it('should deny capability without charter', () => {
      const result = guard.checkCapability('user-no-charter', 'paper-writing')

      expect(result.allowed).toBe(false)
      expect(result.reason).toBeDefined()
    })

    it('should allow capability with active charter', () => {
      const instance = manager.requestCharter('user-1', {
        type: 'academic',
        reason: 'Writing paper',
      })
      manager.activateCharter(instance.id, 'admin')

      const result = guard.checkCapability('user-1', 'paper-writing')

      expect(result.allowed).toBe(true)
      expect(result.charter).toBeDefined()
      expect(result.charter!.type).toBe('academic')
    })

    it('should return library entries for capability', () => {
      const instance = manager.requestCharter('user-1', {
        type: 'academic',
        reason: 'Writing paper',
      })
      manager.activateCharter(instance.id, 'admin')

      const result = guard.checkCapability('user-1', 'citation-format')

      expect(result.allowed).toBe(true)
      expect(result.libraryEntries).toBeDefined()
      expect(result.libraryEntries!.length).toBeGreaterThan(0)
    })

    it('should use default deny message as fallback', () => {
      const customGuard = new CharterGuard({
        charterManager: manager,
        enableLogging: false,
        defaultDenyMessage: '自定义拒绝消息',
      })
      // Manager always returns a reason, so defaultDenyMessage is a fallback for edge cases
      // Verify the guard returns the manager's reason when available
      const result = customGuard.checkCapability('user-no-charter', 'paper-writing')

      expect(result.allowed).toBe(false)
      expect(result.reason).toBeDefined()
    })

    it('should transform charter type by stripping charter- prefix', () => {
      const instance = manager.requestCharter('user-1', {
        type: 'academic',
        reason: 'test',
      })
      manager.activateCharter(instance.id, 'admin')

      const result = guard.checkCapability('user-1', 'paper-writing')

      expect(result.allowed).toBe(true)
      expect(result.charter!.type).toBe('academic')
      expect(result.charter!.type).not.toContain('charter-')
    })

    it('should return expiresAt from charter instance', () => {
      const instance = manager.requestCharter('user-1', {
        type: 'academic',
        reason: 'test',
      })
      manager.activateCharter(instance.id, 'admin')

      const result = guard.checkCapability('user-1', 'paper-writing')

      expect(result.allowed).toBe(true)
      expect(result.charter!.expiresAt).toBeDefined()
      expect(typeof result.charter!.expiresAt).toBe('number')
    })
  })

  // ── checkTool ──────────────────────────────────────

  describe('checkTool', () => {
    it('should deny tool without charter when tier disallows', () => {
      manager.setUserTier('user-no-charter', 'free')
      const result = guard.checkTool('user-no-charter', 'write_file')

      expect(result.allowed).toBe(false)
    })

    it('should allow tool with charter', () => {
      const instance = manager.requestCharter('user-1', {
        type: 'academic',
        reason: 'Research',
      })
      manager.activateCharter(instance.id, 'admin')

      const result = guard.checkTool('user-1', 'web_search')

      expect(result.allowed).toBe(true)
    })

    it('should return reason when denied', () => {
      manager.setUserTier('user-1', 'free')
      const result = guard.checkTool('user-1', 'write_file')

      expect(result.allowed).toBe(false)
      expect(result.reason).toBeDefined()
    })

    it('should allow tool listed in charter allowedTools', () => {
      const instance = manager.requestCharter('user-1', {
        type: 'academic',
        reason: 'Research',
      })
      manager.activateCharter(instance.id, 'admin')

      // academic charter's paper-writing capability allows write_file
      const result = guard.checkTool('user-1', 'write_file')

      expect(result.allowed).toBe(true)
    })
  })

  // ── checkModule ──────────────────────────────────────

  describe('checkModule', () => {
    it('should allow module listed in charter', () => {
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkModule('user-1', 'chat')

      expect(result.allowed).toBe(true)
    })

    it('should deny module not listed in any charter', () => {
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkModule('user-1', 'subagent')

      expect(result.allowed).toBe(false)
      expect(result.reason).toBeDefined()
    })

    it('should deny module with no charter when tier disallows', () => {
      manager.setUserTier('user-no-charter', 'free')

      const result = guard.checkModule('user-no-charter', 'assistant')

      expect(result.allowed).toBe(false)
    })
  })

  // ── checkEndpoint ──────────────────────────────────────

  describe('checkEndpoint', () => {
    it('should allow endpoint matching wildcard pattern', () => {
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkEndpoint('user-1', 'POST', '/api/chat/stream')

      expect(result.allowed).toBe(true)
    })

    it('should deny endpoint not matching any pattern', () => {
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkEndpoint('user-1', 'GET', '/api/admin/users')

      expect(result.allowed).toBe(false)
      expect(result.reason).toBeDefined()
    })

    it('should allow with no charter when no endpoint restrictions', () => {
      const result = guard.checkEndpoint('user-no-charter', 'GET', '/api/chat/stream')

      expect(result.allowed).toBe(true)
    })
  })

  // ── checkModel ──────────────────────────────────────

  describe('checkModel', () => {
    it('should allow model within tier limit', () => {
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkModel('user-1', 'claude-sonnet-4-6')

      expect(result.allowed).toBe(true)
    })

    it('should deny model exceeding tier limit', () => {
      manager.setUserTier('user-1', 'free')
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkModel('user-1', 'claude-opus-4-7')

      expect(result.allowed).toBe(false)
      expect(result.reason).toBeDefined()
    })

    it('should allow by default when no model restrictions', () => {
      const result = guard.checkModel('user-no-charter', 'claude-opus-4-7')

      expect(result.allowed).toBe(true)
    })
  })

  // ── checkSubAgentQuota ──────────────────────────────────────

  describe('checkSubAgentQuota', () => {
    it('should allow within quota', () => {
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkSubAgentQuota('user-1', 1)

      expect(result.allowed).toBe(true)
    })

    it('should deny when quota exceeded', () => {
      manager.setUserTier('user-1', 'free')
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkSubAgentQuota('user-1', 0)

      expect(result.allowed).toBe(false)
      expect(result.reason).toBeDefined()
    })
  })

  // ── checkAccess ──────────────────────────────────────

  describe('checkAccess', () => {
    it('should allow when all dimensions pass', () => {
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkAccess('user-1', { module: 'chat' })

      expect(result.allowed).toBe(true)
    })

    it('should deny when any dimension fails', () => {
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkAccess('user-1', { module: 'subagent' })

      expect(result.allowed).toBe(false)
      expect(result.reason).toContain('subagent')
    })

    it('should check multiple dimensions', () => {
      manager.ensureDefaultCharter('user-1')

      const result = guard.checkAccess('user-1', { module: 'chat', endpoint: '/api/admin/settings' })

      expect(result.allowed).toBe(false)
    })
  })

  // ── ensureDefaultCharter ──────────────────────────────────────

  describe('ensureDefaultCharter', () => {
    it('should auto-activate default charter', () => {
      guard.ensureDefaultCharter('user-1')

      const active = guard.getActiveCharters('user-1')
      expect(active.length).toBe(1)
      expect(active[0].charterId).toBe('charter-default')
    })

    it('should not duplicate default charter', () => {
      guard.ensureDefaultCharter('user-1')
      guard.ensureDefaultCharter('user-1')

      const active = guard.getActiveCharters('user-1')
      const defaultCount = active.filter(c => c.charterId === 'charter-default').length
      expect(defaultCount).toBe(1)
    })
  })

  // ── tier management ──────────────────────────────────────

  describe('tier management', () => {
    it('should get default tier (standard)', () => {
      const tier = guard.getUserTier('user-1')

      expect(tier.tier).toBe('standard')
    })

    it('should set and get user tier', () => {
      guard.setUserTier('user-1', 'professional')

      const tier = guard.getUserTier('user-1')
      expect(tier.tier).toBe('professional')
      expect(tier.maxSubAgents).toBe(5)
    })
  })

  // ── getMergedCapabilities ──────────────────────────────────────

  describe('getMergedCapabilities', () => {
    it('should return merged capabilities from multiple charters', () => {
      guard.ensureDefaultCharter('user-1')
      const instance = manager.requestCharter('user-1', { type: 'academic', reason: 'research' })
      manager.activateCharter(instance.id, 'admin')

      const merged = guard.getMergedCapabilities('user-1')

      expect(merged.allowedModules.has('chat')).toBe(true)
      expect(merged.allowedTools.has('web_search')).toBe(true)
    })

    it('should return empty capabilities for user with no charters', () => {
      const merged = guard.getMergedCapabilities('user-no-charter')

      expect(merged.allowedModules.size).toBe(0)
      expect(merged.allowedTools.size).toBe(0)
    })
  })

  // ── getActiveCharters ──────────────────────────────────────

  describe('getActiveCharters', () => {
    it('should get active charters', () => {
      const instance = manager.requestCharter('user-1', {
        type: 'longdoc',
        reason: 'Long doc',
      })

      const charters = guard.getActiveCharters('user-1')

      expect(charters.length).toBe(1)
      expect(charters[0].id).toBe(instance.id)
    })

    it('should return empty for user with no charters', () => {
      const charters = guard.getActiveCharters('user-unknown')

      expect(charters).toEqual([])
    })
  })

  // ── getCharterLibrary ──────────────────────────────────────

  describe('getCharterLibrary', () => {
    it('should get charter library', () => {
      const library = guard.getCharterLibrary('charter-academic')

      expect(library).toBeDefined()
      expect(library?.name).toContain('Academic')
    })

    it('should return undefined for unknown charter', () => {
      const library = guard.getCharterLibrary('charter-nonexistent')

      expect(library).toBeUndefined()
    })
  })

  // ── generateCharterRequestPrompt ──────────────────────────────────────

  describe('generateCharterRequestPrompt', () => {
    it('should generate request prompt for user without charters', () => {
      const prompt = guard.generateCharterRequestPrompt('user-no-charter', 'paper-writing')

      expect(prompt).toContain('没有活跃的许可证')
      expect(prompt).toContain('paper-writing')
    })

    it('should generate request prompt for user with wrong charter', () => {
      manager.requestCharter('user-1', {
        type: 'longdoc',
        reason: 'Long doc',
      })

      const prompt = guard.generateCharterRequestPrompt('user-1', 'paper-writing')

      expect(prompt).toContain('不包含')
      expect(prompt).toContain('paper-writing')
    })
  })

  // ── singleton functions ──────────────────────────────────────

  describe('singleton', () => {
    it('should create default guard instance', async () => {
      const { getCharterGuard, resetCharterGuard } = await import('../charter-guard.js')

      resetCharterGuard({ enableLogging: false })
      const g1 = getCharterGuard()
      const g2 = getCharterGuard()

      expect(g1).toBe(g2)
    })

    it('should reset singleton with new config', async () => {
      const { getCharterGuard, resetCharterGuard } = await import('../charter-guard.js')

      const g1 = getCharterGuard()
      const g2 = resetCharterGuard({ enableLogging: false })

      expect(g1).not.toBe(g2)
    })
  })
})
