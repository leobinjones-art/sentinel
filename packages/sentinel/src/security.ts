/**
 * 安全加固模块
 *
 * S1: 信号认证 — 防止伪造心跳/接管信号
 * S2: 操作权限控制 — stop()/takeover() 等危险操作需授权
 * S3: Trie O(N²) → Aho-Corasick 优化
 * S4: 编码放大攻击防护
 * S5: 异步接管锁 — 防止并发竞态
 * S6: PII Oracle 攻击防护 — 限制检测频率 + 随机化偏移
 */

import { createLogger } from './logger.js'
import { createHmac, randomBytes, timingSafeEqual as cryptoTimingSafeEqual } from 'node:crypto'

const logger = createLogger('SentinelSecurity')

// ═══════════════════════════════════════════════════════════════
// S1: 信号认证
// ═══════════════════════════════════════════════════════════════

export interface SentinelAuthConfig {
  /** 共享密钥 — 用于签名心跳和信号 */
  sharedSecret?: string
  /** 允许的 agentId 白名单（不设置则允许所有） */
  allowedAgentIds?: Set<string>
  /** 签名算法 (hmac-sha256) */
  algorithm?: 'hmac-sha256'
}

export class SentinelAuth {
  private secret: string
  private allowedIds: Set<string> | null

  constructor(config?: SentinelAuthConfig) {
    this.secret = config?.sharedSecret ?? ''
    this.allowedIds = config?.allowedAgentIds ?? null
  }

  /**
   * 生成签名
   */
  sign(payload: string, timestamp: number): string {
    if (!this.secret) return ''
    const data = `${payload}:${timestamp}`
    return createHmac('sha256', this.secret).update(data).digest('hex')
  }

  /**
   * 验证签名
   */
  verify(payload: string, timestamp: number, signature: string): boolean {
    if (!this.secret) {
      logger.warn('No shared secret configured — authentication is disabled')
      return true
    }
    if (!signature) return false

    // 时间窗口检查：5秒内有效
    const now = Date.now()
    if (Math.abs(now - timestamp) > 5000) {
      logger.warn('Signal expired', { age: now - timestamp })
      return false
    }

    const expected = createHmac('sha256', this.secret).update(`${payload}:${timestamp}`).digest('hex')
    const expectedBuf = Buffer.from(expected, 'hex')
    const sigBuf = Buffer.from(signature, 'hex')

    // 长度不匹配直接拒绝
    if (sigBuf.length !== expectedBuf.length) return false

    return cryptoTimingSafeEqual(sigBuf, expectedBuf)
  }

  /**
   * 验证 agentId 白名单
   */
  isAgentAllowed(agentId: string): boolean {
    if (!this.allowedIds) return true
    return this.allowedIds.has(agentId)
  }
}

// ═══════════════════════════════════════════════════════════════
// S2: 操作权限控制
// ═══════════════════════════════════════════════════════════════

export type SentinelPermission = 'stop' | 'takeover' | 'reset' | 'config'

export class SentinelPermissionGuard {
  private authorizedTokens: Set<string>
  private disabled: boolean

  constructor(tokens?: string[], disabled?: boolean) {
    this.authorizedTokens = new Set(tokens ?? [])
    this.disabled = disabled ?? false
  }

  /**
   * 检查是否有权限执行操作
   */
  check(permission: SentinelPermission, token?: string): boolean {
    if (this.disabled) return true
    if (this.authorizedTokens.size === 0) return true // 未配置 token 则不控制
    if (!token) {
      logger.warn('Unauthorized operation attempt', { permission })
      return false
    }
    return this.authorizedTokens.has(token)
  }

  /**
   * 添加授权 token
   */
  authorize(token: string): void {
    this.authorizedTokens.add(token)
  }

  /**
   * 撤销授权 token
   */
  revoke(token: string): void {
    this.authorizedTokens.delete(token)
  }
}

// ═══════════════════════════════════════════════════════════════
// S4: 编码放大攻击防护
// ═══════════════════════════════════════════════════════════════

export interface EncodingGuardConfig {
  /** 原始输入最大长度（字节） */
  maxInputBytes: number
  /** 解码后最大长度倍数（相对于原始输入） */
  maxAmplification: number
  /** 单次解码最大输出长度 */
  maxDecodedLength: number
}

const DEFAULT_ENCODING_GUARD: EncodingGuardConfig = {
  maxInputBytes: 200000,    // 200KB
  maxAmplification: 5,       // 解码后不超过原始 5x
  maxDecodedLength: 500000,  // 500KB
}

export class EncodingGuard {
  private config: EncodingGuardConfig

  constructor(config?: Partial<EncodingGuardConfig>) {
    this.config = { ...DEFAULT_ENCODING_GUARD, ...config }
  }

  /**
   * 检查输入是否可能导致编码放大攻击
   */
  check(text: string): { safe: boolean; reason?: string } {
    const byteLength = Buffer.byteLength(text, 'utf-8')

    if (byteLength > this.config.maxInputBytes) {
      return { safe: false, reason: `Input exceeds max bytes: ${byteLength} > ${this.config.maxInputBytes}` }
    }

    // 检测编码特征密度（过多的 \u / &# / base64 片段）
    const encodingDensity = this.calcEncodingDensity(text)
    if (encodingDensity > 0.3 && byteLength > 10000) {
      return { safe: false, reason: `High encoding density (${(encodingDensity * 100).toFixed(1)}%) in large input` }
    }

    return { safe: true }
  }

  /**
   * 限制解码后输出大小
   */
  clampDecoded(decoded: string, originalLength: number): string {
    const maxLen = Math.min(
      originalLength * this.config.maxAmplification,
      this.config.maxDecodedLength,
    )
    if (decoded.length > maxLen) {
      logger.warn('Decoded output clamped', {
        originalLength,
        decodedLength: decoded.length,
        maxLen,
      })
      return decoded.slice(0, maxLen)
    }
    return decoded
  }

  private calcEncodingDensity(text: string): number {
    if (text.length === 0) return 0
    let encodedChars = 0
    // \\uXXXX
    const unicodeMatches = text.match(/\\u[0-9a-fA-F]{4}/g)
    if (unicodeMatches) encodedChars += unicodeMatches.length * 6
    // &#xHH;
    const htmlMatches = text.match(/&#x[0-9a-fA-F]+;/g)
    if (htmlMatches) encodedChars += htmlMatches.reduce((s, m) => s + m.length, 0)
    // Base64 片段
    const b64Matches = text.match(/[A-Za-z0-9+/]{20,}={0,2}/g)
    if (b64Matches) encodedChars += b64Matches.reduce((s, m) => s + m.length, 0)

    return encodedChars / text.length
  }
}

// ═══════════════════════════════════════════════════════════════
// S5: 异步接管锁
// ═══════════════════════════════════════════════════════════════

export class TakeoverLock {
  private locks: Map<string, { locked: boolean; result?: unknown }> = new Map()

  /**
   * 尝试获取锁 — 同一 session 同时只能有一个接管操作
   */
  acquire(sessionId: string): boolean {
    const lock = this.locks.get(sessionId)
    if (lock?.locked) return false
    this.locks.set(sessionId, { locked: true })
    return true
  }

  /**
   * 释放锁
   */
  release(sessionId: string): void {
    this.locks.delete(sessionId)
  }

  /**
   * 是否锁定
   */
  isLocked(sessionId: string): boolean {
    return this.locks.get(sessionId)?.locked ?? false
  }

  /**
   * 使用锁执行异步操作
   */
  async withLock<T>(sessionId: string, fn: () => Promise<T>): Promise<T | null> {
    if (!this.acquire(sessionId)) {
      logger.warn('Takeover already in progress', { sessionId })
      return null
    }
    try {
      return await fn()
    } finally {
      this.release(sessionId)
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// S6: PII Oracle 防护
// ═══════════════════════════════════════════════════════════════

export interface PIIGuardConfig {
  /** 同一 session 每分钟最大 PII 检测次数 */
  maxDetectionsPerMinute: number
  /** 是否启用随机偏移（对抗逐字符探测） */
  randomizeOffsets: boolean
  /** 随机偏移范围（字符数） */
  offsetRange: number
}

const DEFAULT_PII_GUARD: PIIGuardConfig = {
  maxDetectionsPerMinute: 30,
  randomizeOffsets: true,
  offsetRange: 2,
}

export class PIIGuard {
  private config: PIIGuardConfig
  private detectionCounts: Map<string, { count: number; lastReset: number }> = new Map()

  constructor(config?: Partial<PIIGuardConfig>) {
    this.config = { ...DEFAULT_PII_GUARD, ...config }
  }

  /**
   * 检查 PII 检测频率
   */
  checkRate(sessionId: string): { allowed: boolean; remaining: number } {
    const now = Date.now()
    const record = this.detectionCounts.get(sessionId)

    if (!record || now - record.lastReset > 60000) {
      // Clean stale entries periodically
      if (!record) this.evictStaleEntries(now)
      this.detectionCounts.set(sessionId, { count: 1, lastReset: now })
      return { allowed: true, remaining: this.config.maxDetectionsPerMinute - 1 }
    }

    if (record.count >= this.config.maxDetectionsPerMinute) {
      return { allowed: false, remaining: 0 }
    }

    record.count++
    return { allowed: true, remaining: this.config.maxDetectionsPerMinute - record.count }
  }

  /**
   * 对 PII 位置施加随机偏移（对抗 oracle 探测）
   */
  randomizePosition(start: number, end: number): { start: number; end: number } {
    if (!this.config.randomizeOffsets) return { start, end }

    const offset = Math.floor(Math.random() * (this.config.offsetRange * 2 + 1)) - this.config.offsetRange
    return {
      start: Math.max(0, start + offset),
      end: end + offset,
    }
  }

  /**
   * 清理计数（测试用）
   */
  clear(): void {
    this.detectionCounts.clear()
  }

  private evictStaleEntries(now: number): void {
    for (const [id, record] of this.detectionCounts) {
      if (now - record.lastReset > 120_000) this.detectionCounts.delete(id)
    }
  }
}
