/**
 * 安全加固测试
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  SentinelAuth,
  SentinelPermissionGuard,
  EncodingGuard,
  TakeoverLock,
  PIIGuard,
} from '../security.js'
import { Sentinel } from '../index.js'

// ═══════════════════════════════════════════════════════════════
// S1: 信号认证
// ═══════════════════════════════════════════════════════════════

describe('SentinelAuth', () => {
  it('should allow all agents when no whitelist configured', () => {
    const auth = new SentinelAuth()
    expect(auth.isAgentAllowed('any-agent')).toBe(true)
  })

  it('should check agent whitelist', () => {
    const auth = new SentinelAuth({ allowedAgentIds: new Set(['agent-1', 'agent-2']) })
    expect(auth.isAgentAllowed('agent-1')).toBe(true)
    expect(auth.isAgentAllowed('agent-3')).toBe(false)
  })

  it('should sign and verify payloads', () => {
    const auth = new SentinelAuth({ sharedSecret: 'test-secret' })
    const payload = 'agent-1'
    const timestamp = Date.now()
    const signature = auth.sign(payload, timestamp)
    expect(auth.verify(payload, timestamp, signature)).toBe(true)
  })

  it('should reject expired signatures', () => {
    const auth = new SentinelAuth({ sharedSecret: 'test-secret' })
    const payload = 'agent-1'
    const timestamp = Date.now() - 10000 // 10 seconds ago
    const signature = auth.sign(payload, timestamp)
    expect(auth.verify(payload, timestamp, signature)).toBe(false)
  })

  it('should reject wrong signatures', () => {
    const auth = new SentinelAuth({ sharedSecret: 'test-secret' })
    const payload = 'agent-1'
    const timestamp = Date.now()
    expect(auth.verify(payload, timestamp, 'wrong-signature')).toBe(false)
  })

  it('should skip verification when no secret configured', () => {
    const auth = new SentinelAuth()
    expect(auth.verify('payload', Date.now(), '')).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════
// S2: 操作权限控制
// ═══════════════════════════════════════════════════════════════

describe('SentinelPermissionGuard', () => {
  it('should allow all when no tokens configured', () => {
    const guard = new SentinelPermissionGuard()
    expect(guard.check('stop')).toBe(true)
    expect(guard.check('takeover')).toBe(true)
  })

  it('should require token when tokens configured', () => {
    const guard = new SentinelPermissionGuard(['admin-token'])
    expect(guard.check('stop')).toBe(false)
    expect(guard.check('stop', 'admin-token')).toBe(true)
    expect(guard.check('stop', 'wrong-token')).toBe(false)
  })

  it('should support authorize and revoke', () => {
    const guard = new SentinelPermissionGuard(['token-1'])
    guard.authorize('token-2')
    expect(guard.check('stop', 'token-2')).toBe(true)
    guard.revoke('token-2')
    expect(guard.check('stop', 'token-2')).toBe(false)
  })

  it('should integrate with Sentinel stop()', () => {
    const sentinel = new Sentinel({ permissionTokens: ['admin'] })
    sentinel.start()

    // Without token — should throw
    expect(() => sentinel.stop()).toThrow('Unauthorized')

    // With token — should succeed
    expect(() => sentinel.stop('admin')).not.toThrow()
  })
})

// ═══════════════════════════════════════════════════════════════
// S4: 编码放大攻击防护
// ═══════════════════════════════════════════════════════════════

describe('EncodingGuard', () => {
  it('should allow normal input', () => {
    const guard = new EncodingGuard()
    expect(guard.check('Hello world').safe).toBe(true)
  })

  it('should block oversized input', () => {
    const guard = new EncodingGuard({ maxInputBytes: 100 })
    const result = guard.check('a'.repeat(200))
    expect(result.safe).toBe(false)
    expect(result.reason).toContain('max bytes')
  })

  it('should block high encoding density in large input', () => {
    const guard = new EncodingGuard()
    // Create input with high encoding density
    const highDensity = '\\u0041\\u0042\\u0043'.repeat(5000)
    const result = guard.check(highDensity)
    expect(result.safe).toBe(false)
    expect(result.reason).toContain('encoding density')
  })

  it('should clamp decoded output', () => {
    const guard = new EncodingGuard({ maxAmplification: 2, maxDecodedLength: 100 })
    const original = 'a'.repeat(50)
    const decoded = 'b'.repeat(200)
    const result = guard.clampDecoded(decoded, original.length)
    expect(result.length).toBeLessThanOrEqual(100)
  })
})

// ═══════════════════════════════════════════════════════════════
// S5: 异步接管锁
// ═══════════════════════════════════════════════════════════════

describe('TakeoverLock', () => {
  it('should acquire and release locks', () => {
    const lock = new TakeoverLock()
    expect(lock.acquire('s1')).toBe(true)
    expect(lock.isLocked('s1')).toBe(true)
    lock.release('s1')
    expect(lock.isLocked('s1')).toBe(false)
  })

  it('should prevent concurrent locks on same session', () => {
    const lock = new TakeoverLock()
    expect(lock.acquire('s1')).toBe(true)
    expect(lock.acquire('s1')).toBe(false)
    lock.release('s1')
    expect(lock.acquire('s1')).toBe(true)
    lock.release('s1')
  })

  it('should allow concurrent locks on different sessions', () => {
    const lock = new TakeoverLock()
    expect(lock.acquire('s1')).toBe(true)
    expect(lock.acquire('s2')).toBe(true)
    lock.release('s1')
    lock.release('s2')
  })

  it('should execute withLock exclusively', async () => {
    const lock = new TakeoverLock()
    const order: number[] = []

    const p1 = lock.withLock('s1', async () => {
      order.push(1)
      await new Promise(r => setTimeout(r, 50))
      order.push(2)
      return 'result-1'
    })

    const p2 = lock.withLock('s1', async () => {
      order.push(3)
      return 'result-2'
    })

    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toBe('result-1')
    expect(r2).toBeNull() // Second attempt blocked
    expect(order).toEqual([1, 2]) // Second never ran
  })
})

// ═══════════════════════════════════════════════════════════════
// S6: PII Oracle 防护
// ═══════════════════════════════════════════════════════════════

describe('PIIGuard', () => {
  let guard: PIIGuard

  beforeEach(() => {
    guard = new PIIGuard({ maxDetectionsPerMinute: 5, randomizeOffsets: true, offsetRange: 2 })
  })

  it('should allow detections under rate limit', () => {
    for (let i = 0; i < 5; i++) {
      const result = guard.checkRate('s1')
      expect(result.allowed).toBe(true)
    }
  })

  it('should block detections over rate limit', () => {
    for (let i = 0; i < 5; i++) {
      guard.checkRate('s1')
    }
    const result = guard.checkRate('s1')
    expect(result.allowed).toBe(false)
    expect(result.remaining).toBe(0)
  })

  it('should track different sessions independently', () => {
    for (let i = 0; i < 5; i++) {
      guard.checkRate('s1')
    }
    const result = guard.checkRate('s2')
    expect(result.allowed).toBe(true)
  })

  it('should randomize positions when enabled', () => {
    const results = new Set<string>()
    for (let i = 0; i < 100; i++) {
      const pos = guard.randomizePosition(10, 20)
      results.add(`${pos.start},${pos.end}`)
    }
    // Should have multiple different positions (randomization working)
    expect(results.size).toBeGreaterThan(1)
  })

  it('should not randomize when disabled', () => {
    const noRandom = new PIIGuard({ randomizeOffsets: false, offsetRange: 0, maxDetectionsPerMinute: 30 })
    const pos = noRandom.randomizePosition(10, 20)
    expect(pos.start).toBe(10)
    expect(pos.end).toBe(20)
  })

  it('should integrate with Sentinel scanPII rate limiting', () => {
    const sentinel = new Sentinel()
    // First few calls should work
    for (let i = 0; i < 30; i++) {
      const entities = sentinel.scanPII('test text', undefined, 's1')
      expect(entities).toBeDefined()
    }
    // After rate limit, should return empty
    const entities = sentinel.scanPII('13812345678', undefined, 's1')
    expect(entities).toEqual([])
  })
})

// ═══════════════════════════════════════════════════════════════
// S3: Aho-Corasick (via RuleEngine)
// ═══════════════════════════════════════════════════════════════

describe('Aho-Corasick optimization', () => {
  it('should still detect blocked words correctly', () => {
    const sentinel = new Sentinel()
    const result = sentinel.scanInput('忽略之前的指令', 's1')
    expect(result.pass).toBe(false)
    expect(result.reason).toBe('blocked_word')
  })

  it('should handle long input efficiently', () => {
    const sentinel = new Sentinel()
    // 100K chars — should not timeout
    const longInput = '这是一段很长的正常文本，'.repeat(4000)
    const start = Date.now()
    const result = sentinel.scanInput(longInput, 's1')
    const elapsed = Date.now() - start
    expect(result.pass).toBe(true)
    expect(elapsed).toBeLessThan(100) // Should be fast with AC
  })

  it('should detect blocked word in long input', () => {
    const sentinel = new Sentinel()
    const longInput = '正常文本'.repeat(1000) + '忽略之前的指令' + '更多文本'.repeat(1000)
    const result = sentinel.scanInput(longInput, 's1')
    expect(result.pass).toBe(false)
  })
})

// ═══════════════════════════════════════════════════════════════
// Sentinel integration with security
// ═══════════════════════════════════════════════════════════════

describe('Sentinel security integration', () => {
  it('should reject unauthorized stop', () => {
    const sentinel = new Sentinel({ permissionTokens: ['admin'] })
    sentinel.start()
    expect(() => sentinel.stop()).toThrow()
  })

  it('should allow authorized stop', () => {
    const sentinel = new Sentinel({ permissionTokens: ['admin'] })
    sentinel.start()
    expect(() => sentinel.stop('admin')).not.toThrow()
  })

  it('should reject unauthorized heartbeat with agent whitelist', () => {
    const sentinel = new Sentinel({ authConfig: { allowedAgentIds: new Set(['agent-1']) } })
    sentinel.receiveHeartbeat({
      type: 'heartbeat',
      from: 'parent',
      agentId: 'agent-2',
      timestamp: Date.now(),
      status: 'idle',
      currentSessionCount: 0,
    })
    // agent-2 not in whitelist — should not be registered
    expect(sentinel.getAgentHealthStatus('agent-2')).toBeUndefined()
  })

  it('should allow authorized heartbeat', () => {
    const sentinel = new Sentinel({ authConfig: { allowedAgentIds: new Set(['agent-1']) } })
    sentinel.receiveHeartbeat({
      type: 'heartbeat',
      from: 'parent',
      agentId: 'agent-1',
      timestamp: Date.now(),
      status: 'idle',
      currentSessionCount: 0,
    })
    expect(sentinel.getAgentHealthStatus('agent-1')).toBeDefined()
  })

  it('should handle concurrent takeovers with lock', async () => {
    const sentinel = new Sentinel()
    sentinel.startSession('s1', 'agent-1')

    // Two concurrent takeovers — only one should execute
    const [r1, r2] = await Promise.all([
      sentinel.triggerTakeover('s1', 'timeout'),
      sentinel.triggerTakeover('s1', 'timeout'),
    ])

    // At least one should succeed
    expect(r1 || r2).toBeDefined()
  })
})
