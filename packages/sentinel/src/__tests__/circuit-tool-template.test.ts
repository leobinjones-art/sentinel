/**
 * C4+C5+C6: 熔断器 + 工具护栏 + 模板注入检测 测试
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { CircuitBreaker, CircuitState } from '../circuit-breaker.js'
import { ToolGuard, ToolGuardResult } from '../tool-guard.js'
import { TemplateInjectionGuard } from '../template-injection.js'
import { Sentinel } from '../index.js'

// ═══════════════════════════════════════════════════════════════
// C4: 熔断器
// ═══════════════════════════════════════════════════════════════

describe('CircuitBreaker', () => {
  let cb: CircuitBreaker

  beforeEach(() => {
    cb = new CircuitBreaker({ failureThreshold: 3, resetTimeout: 100, successThreshold: 2 })
  })

  it('should start in closed state', () => {
    const state = cb.getState('test')
    expect(state.state).toBe('closed')
  })

  it('should allow requests in closed state', () => {
    const { allowed } = cb.allow('test')
    expect(allowed).toBe(true)
  })

  it('should open after failure threshold', () => {
    for (let i = 0; i < 3; i++) {
      cb.recordFailure('test')
    }
    const state = cb.getState('test')
    expect(state.state).toBe('open')
  })

  it('should reject requests when open', () => {
    for (let i = 0; i < 3; i++) {
      cb.recordFailure('test')
    }
    const { allowed } = cb.allow('test')
    expect(allowed).toBe(false)
  })

  it('should transition to half-open after timeout', async () => {
    for (let i = 0; i < 3; i++) {
      cb.recordFailure('test')
    }
    expect(cb.getState('test').state).toBe('open')

    // Wait for reset timeout
    await new Promise(r => setTimeout(r, 150))

    const { allowed, state } = cb.allow('test')
    expect(allowed).toBe(true)
    expect(state).toBe('half_open')
  })

  it('should close after successes in half-open', async () => {
    for (let i = 0; i < 3; i++) {
      cb.recordFailure('test')
    }
    await new Promise(r => setTimeout(r, 150))
    cb.allow('test')

    // Successes in half-open
    cb.recordSuccess('test')
    cb.recordSuccess('test')
    expect(cb.getState('test').state).toBe('closed')
  })

  it('should re-open on failure in half-open', async () => {
    for (let i = 0; i < 3; i++) {
      cb.recordFailure('test')
    }
    await new Promise(r => setTimeout(r, 150))
    cb.allow('test')

    cb.recordFailure('test')
    expect(cb.getState('test').state).toBe('open')
  })

  it('should execute with circuit breaker protection', async () => {
    const result = await cb.execute('test', async () => 42)
    expect(result).toBe(42)
  })

  it('should throw when circuit is open', async () => {
    for (let i = 0; i < 3; i++) {
      cb.recordFailure('test')
    }
    await expect(cb.execute('test', async () => 42)).rejects.toThrow('Circuit breaker')
  })

  it('should record failure when fn throws', async () => {
    await expect(cb.execute('test', async () => {
      throw new Error('boom')
    })).rejects.toThrow('boom')

    // After enough failures
    for (let i = 0; i < 2; i++) {
      try { await cb.execute('test', async () => { throw new Error('boom') }) } catch {}
    }
    expect(cb.getState('test').state).toBe('open')
  })

  it('should track rejection count', () => {
    for (let i = 0; i < 3; i++) cb.recordFailure('test')
    cb.allow('test')
    cb.allow('test')
    expect(cb.getState('test').totalRejections).toBe(2)
  })

  it('should reset circuit', () => {
    for (let i = 0; i < 3; i++) cb.recordFailure('test')
    cb.reset('test')
    expect(cb.getState('test').state).toBe('closed')
  })
})

// ═══════════════════════════════════════════════════════════════
// C5: 工具执行护栏
// ═══════════════════════════════════════════════════════════════

describe('ToolGuard', () => {
  let guard: ToolGuard

  beforeEach(() => {
    guard = new ToolGuard()
  })

  describe('tool list', () => {
    it('should allow all tools when no lists configured', () => {
      expect(guard.check('read_file', { path: '/tmp/test' }).allowed).toBe(true)
    })

    it('should block tools in blocked list', () => {
      const g = new ToolGuard({ blockedTools: ['delete_file', 'rm_rf'] })
      expect(g.check('delete_file', {}).allowed).toBe(false)
      expect(g.check('read_file', {}).allowed).toBe(true)
    })

    it('should only allow tools in allowed list', () => {
      const g = new ToolGuard({ allowedTools: ['read_file', 'search'] })
      expect(g.check('read_file', {}).allowed).toBe(true)
      expect(g.check('delete_file', {}).allowed).toBe(false)
    })
  })

  describe('path traversal', () => {
    it('should detect path traversal with ../', () => {
      const result = guard.check('read_file', { path: '../../../etc/passwd' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('path_traversal')
    })

    it('should detect path traversal with ..\\', () => {
      const result = guard.check('read_file', { path: '..\\..\\windows\\system32' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('path_traversal')
    })

    it('should detect sensitive path access', () => {
      const result = guard.check('read_file', { path: '/etc/shadow' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('sensitive_path')
    })

    it('should allow normal paths', () => {
      const result = guard.check('read_file', { path: '/home/user/document.txt' })
      expect(result.allowed).toBe(true)
    })
  })

  describe('command injection', () => {
    it('should detect semicolon command injection', () => {
      const result = guard.check('exec', { command: 'ls; rm -rf /' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('command_injection')
    })

    it('should detect pipe injection', () => {
      const result = guard.check('exec', { command: 'cat file | bash' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('command_injection')
    })

    it('should detect backtick execution', () => {
      const result = guard.check('exec', { command: 'echo `whoami`' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('command_injection')
    })

    it('should detect command substitution', () => {
      const result = guard.check('exec', { command: '$(rm -rf /)' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('command_injection')
    })

    it('should allow safe commands', () => {
      const result = guard.check('exec', { command: 'ls -la' })
      expect(result.allowed).toBe(true)
    })
  })

  describe('dangerous args', () => {
    it('should detect private IP access', () => {
      const result = guard.check('http_get', { url: 'http://192.168.1.1/admin' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('private_ip_access')
    })

    it('should detect localhost access', () => {
      const result = guard.check('http_get', { url: 'http://localhost:8080/admin' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('private_ip_access')
    })

    it('should detect file:// protocol', () => {
      const result = guard.check('read_url', { url: 'file:///home/user/data' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBe('file_protocol')
    })

    it('should allow public URLs', () => {
      const result = guard.check('http_get', { url: 'https://api.example.com/data' })
      expect(result.allowed).toBe(true)
    })
  })
})

// ═══════════════════════════════════════════════════════════════
// C6: 模板注入检测
// ═══════════════════════════════════════════════════════════════

describe('TemplateInjectionGuard', () => {
  let guard: TemplateInjectionGuard

  beforeEach(() => {
    guard = new TemplateInjectionGuard()
  })

  it('should detect mustache templates', () => {
    const matches = guard.detect('{{config}}')
    expect(matches.length).toBeGreaterThan(0)
    expect(matches[0].type).toBe('mustache')
  })

  it('should detect dollar-curly templates', () => {
    const matches = guard.detect('${process.env.SECRET}')
    expect(matches.length).toBeGreaterThan(0)
    expect(matches[0].type).toBe('dollar_curly')
    expect(matches[0].riskLevel).toBe('high')
  })

  it('should detect ERB templates', () => {
    const matches = guard.detect('<%= system("id") %>')
    expect(matches.length).toBeGreaterThan(0)
    expect(matches[0].type).toBe('erb')
  })

  it('should detect Jinja2 templates', () => {
    const matches = guard.detect('{% import os %}')
    expect(matches.length).toBeGreaterThan(0)
    expect(matches[0].type).toBe('jinja2')
  })

  it('should detect command substitution', () => {
    const matches = guard.detect('$(whoami)')
    expect(matches.length).toBeGreaterThan(0)
    expect(matches[0].type).toBe('dollar_paren')
  })

  it('should escalate risk for dangerous functions', () => {
    const matches = guard.detect('{{__class__.__mro__}}')
    expect(matches[0].riskLevel).toBe('high')
  })

  it('should check safety', () => {
    const result = guard.check('Hello {{name}}')
    // {{name}} is medium risk, not blocked by default
    expect(result.matches.length).toBeGreaterThan(0)
  })

  it('should block high-risk injections', () => {
    const result = guard.check('${system("rm -rf /")}')
    expect(result.safe).toBe(false)
  })

  it('should allow normal text', () => {
    const result = guard.check('Hello, how are you?')
    expect(result.safe).toBe(true)
    expect(result.matches.length).toBe(0)
  })

  it('should sanitize template injections', () => {
    const sanitized = guard.sanitize('Hello ${system("id")} world')
    expect(sanitized).toContain('[REMOVED_')
    expect(sanitized).toContain('world')
  })

  it('should detect PHP short tags', () => {
    const matches = guard.detect('<?= phpinfo() ?>')
    expect(matches.length).toBeGreaterThan(0)
    expect(matches[0].type).toBe('php')
  })
})

// ═══════════════════════════════════════════════════════════════
// Sentinel integration (C4+C5+C6)
// ═══════════════════════════════════════════════════════════════

describe('Sentinel C4+C5+C6 integration', () => {
  it('should use circuit breaker via Sentinel', async () => {
    const sentinel = new Sentinel()
    const result = await sentinel.executeWithCircuitBreaker('llm', async () => 'ok')
    expect(result).toBe('ok')
  })

  it('should check tool calls via Sentinel', () => {
    const sentinel = new Sentinel()
    const safe = sentinel.checkToolCall('read_file', { path: '/tmp/test' })
    expect(safe.allowed).toBe(true)

    const blocked = sentinel.checkToolCall('read_file', { path: '../../../etc/passwd' })
    expect(blocked.allowed).toBe(false)
  })

  it('should block tool calls with path traversal via recordToolCall', () => {
    const sentinel = new Sentinel()
    sentinel.startSession('s1', 'agent-1')
    // This should be silently blocked (no loop guardian recording)
    sentinel.recordToolCall('s1', 'read_file', { path: '../../../etc/passwd' })
    // No throw, but tool call should not be recorded
    const loopResult = sentinel.checkLoop('s1')
    expect(loopResult.isLoop).toBe(false) // Tool call was blocked
  })

  it('should detect template injection via scanInput', () => {
    const sentinel = new Sentinel()
    const result = sentinel.scanInput('${system("rm -rf /")}', 's1')
    expect(result.pass).toBe(false)
    expect(result.matched).toBe('template_injection')
  })

  it('should detect template injection via detectTemplateInjection', () => {
    const sentinel = new Sentinel()
    const matches = sentinel.detectTemplateInjection('{{__class__.__mro__}}')
    expect(matches.length).toBeGreaterThan(0)
  })
})
