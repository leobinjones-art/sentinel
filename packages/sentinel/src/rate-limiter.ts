/**
 * 速率限制增强
 *
 * C10: Token bucket + 语义去重 + 突发检测
 * - 令牌桶限流（每 session 每分钟令牌数）
 * - 语义去重（相同/相似请求不重复计费限额）
 * - 突发检测（短时间内请求量突增）
 */

import { createLogger } from './logger.js'

const logger = createLogger('RateLimiter')

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  retryAfterMs?: number
  reason?: string
}

export interface RateLimiterConfig {
  /** 令牌桶容量 */
  bucketCapacity: number
  /** 令牌填充速率（每秒） */
  refillRate: number
  /** 语义去重窗口（ms） */
  dedupWindow: number
  /** 语义相似度阈值（0-1，越高越严格） */
  dedupSimilarityThreshold: number
  /** 突发检测倍数（当前速率 > 均值 * 倍数 则判定突发） */
  burstMultiplier: number
  /** 突发检测窗口（ms） */
  burstWindow: number
  /** 突发检测最小样本数 */
  burstMinSamples: number
}

const DEFAULT_CONFIG: RateLimiterConfig = {
  bucketCapacity: 60,
  refillRate: 1,
  dedupWindow: 5000,
  dedupSimilarityThreshold: 0.85,
  burstMultiplier: 3,
  burstWindow: 60000,
  burstMinSamples: 10,
}

// ═══════════════════════════════════════════════════════════════
// 令牌桶
// ═══════════════════════════════════════════════════════════════

interface TokenBucket {
  tokens: number
  lastRefill: number
}

// ═══════════════════════════════════════════════════════════════
// 语义去重存储
// ═══════════════════════════════════════════════════════════════

interface DedupEntry {
  hash: string
  timestamp: number
}

// ═══════════════════════════════════════════════════════════════
// 速率限制器
// ═══════════════════════════════════════════════════════════════

export class EnhancedRateLimiter {
  private config: RateLimiterConfig
  private buckets: Map<string, TokenBucket> = new Map()
  private dedupStore: Map<string, DedupEntry[]> = new Map()
  private requestTimestamps: Map<string, number[]> = new Map()
  private lastCleanup = Date.now()
  private readonly CLEANUP_INTERVAL = 300_000 // 5 min

  constructor(config?: Partial<RateLimiterConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * 检查速率限制
   */
  check(key: string, content?: string): RateLimitResult {
    // Periodic cleanup of stale entries
    const now = Date.now()
    if (now - this.lastCleanup > this.CLEANUP_INTERVAL) {
      this.lastCleanup = now
      // Remove empty dedup entries
      for (const [k, entries] of this.dedupStore) {
        const filtered = entries.filter(e => now - e.timestamp < this.config.dedupWindow)
        if (filtered.length === 0) this.dedupStore.delete(k)
        else this.dedupStore.set(k, filtered)
      }
      // Remove empty timestamp entries
      for (const [k, timestamps] of this.requestTimestamps) {
        const filtered = timestamps.filter(t => now - t < this.config.burstWindow)
        if (filtered.length === 0) this.requestTimestamps.delete(k)
        else this.requestTimestamps.set(k, filtered)
      }
    }
    // 1. 语义去重检查
    if (content) {
      const dedupResult = this.checkDedup(key, content)
      if (dedupResult.isDuplicate) {
        logger.info('Duplicate request detected', { key })
        return {
          allowed: true,
          remaining: dedupResult.remaining,
          reason: 'duplicate_detected',
        }
      }
    }

    // 2. 突发检测
    const burstResult = this.checkBurst(key)

    // 3. 令牌桶检查
    const bucket = this.getOrCreateBucket(key)
    this.refill(bucket)

    if (bucket.tokens < 1) {
      const retryAfterMs = Math.ceil((1 - bucket.tokens) / this.config.refillRate * 1000)
      logger.warn('Rate limit exceeded', { key, retryAfterMs })
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
        reason: 'rate_limit_exceeded',
      }
    }

    // 突发检测 — 不阻止但降低配额
    if (burstResult.isBurst) {
      logger.warn('Burst detected', { key, currentRate: burstResult.currentRate, avgRate: burstResult.avgRate })
      // 突发时消耗双倍令牌
      bucket.tokens -= 1
    }

    bucket.tokens -= 1

    // 记录请求时间
    this.recordRequest(key)

    return {
      allowed: true,
      remaining: Math.floor(bucket.tokens),
    }
  }

  /**
   * 重置 key 的限流
   */
  reset(key: string): void {
    this.buckets.delete(key)
    this.dedupStore.delete(key)
    this.requestTimestamps.delete(key)
  }

  /**
   * 清理所有
   */
  clear(): void {
    this.buckets.clear()
    this.dedupStore.clear()
    this.requestTimestamps.clear()
  }

  // ─── 内部方法 ───────────────────────────────────────

  private getOrCreateBucket(key: string): TokenBucket {
    let bucket = this.buckets.get(key)
    if (!bucket) {
      bucket = { tokens: this.config.bucketCapacity, lastRefill: Date.now() }
      this.buckets.set(key, bucket)
    }
    return bucket
  }

  private refill(bucket: TokenBucket): void {
    const now = Date.now()
    const elapsed = (now - bucket.lastRefill) / 1000
    bucket.tokens = Math.min(
      this.config.bucketCapacity,
      bucket.tokens + elapsed * this.config.refillRate,
    )
    bucket.lastRefill = now
  }

  private checkDedup(key: string, content: string): { isDuplicate: boolean; remaining: number } {
    const now = Date.now()
    let entries = this.dedupStore.get(key) ?? []

    // 清理过期条目
    entries = entries.filter(e => now - e.timestamp < this.config.dedupWindow)

    const contentHash = this.simpleHash(content)

    // 检查相似度
    for (const entry of entries) {
      if (this.similarity(contentHash, entry.hash) >= this.config.dedupSimilarityThreshold) {
        entries.push({ hash: contentHash, timestamp: now })
        this.dedupStore.set(key, entries)
        return { isDuplicate: true, remaining: 0 }
      }
    }

    entries.push({ hash: contentHash, timestamp: now })
    // Remove empty keys after filtering
    if (entries.length === 0) {
      this.dedupStore.delete(key)
    } else {
      this.dedupStore.set(key, entries)
    }
    return { isDuplicate: false, remaining: entries.length }
  }

  private checkBurst(key: string): { isBurst: boolean; currentRate: number; avgRate: number } {
    const now = Date.now()
    let timestamps = this.requestTimestamps.get(key) ?? []

    // 只保留窗口内的时间戳
    timestamps = timestamps.filter(t => now - t < this.config.burstWindow)

    if (timestamps.length < this.config.burstMinSamples) {
      return { isBurst: false, currentRate: 0, avgRate: 0 }
    }

    // 当前速率（最近 10 秒的请求数 * 6 = 每分钟请求数）
    const recentWindow = 10000
    const recentCount = timestamps.filter(t => now - t < recentWindow).length
    const currentRate = recentCount * (60000 / recentWindow)

    // 平均速率
    const windowDuration = (now - timestamps[0]) / 60000
    const avgRate = windowDuration > 0 ? timestamps.length / windowDuration : 0

    return {
      isBurst: avgRate > 0 && currentRate > avgRate * this.config.burstMultiplier,
      currentRate,
      avgRate,
    }
  }

  private recordRequest(key: string): void {
    const now = Date.now()
    let timestamps = this.requestTimestamps.get(key) ?? []
    timestamps.push(now)
    // 保留窗口内
    timestamps = timestamps.filter(t => now - t < this.config.burstWindow)
    this.requestTimestamps.set(key, timestamps)
  }

  private simpleHash(text: string): string {
    let hash = 0
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash |= 0
    }
    return hash.toString(36)
  }

  private similarity(hash1: string, hash2: string): number {
    if (hash1 === hash2) return 1
    // Simple character-level comparison
    const len = Math.max(hash1.length, hash2.length)
    if (len === 0) return 1
    let matches = 0
    for (let i = 0; i < Math.min(hash1.length, hash2.length); i++) {
      if (hash1[i] === hash2[i]) matches++
    }
    return matches / len
  }
}
