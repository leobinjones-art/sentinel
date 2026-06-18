/**
 * TTL Map — 带 TTL 自动清理的 Map
 *
 * 解决多个模块中 Map 无限增长的问题
 */

export class TTLMap<K, V> {
  private store: Map<K, { value: V; expiresAt: number }> = new Map()
  private ttlMs: number
  private cleanupInterval: ReturnType<typeof setInterval> | null = null
  private cleanupIntervalMs: number

  constructor(ttlMs: number, cleanupIntervalMs: number = 60_000) {
    this.ttlMs = ttlMs
    this.cleanupIntervalMs = cleanupIntervalMs
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key)
    if (!entry) return undefined
    if (entry.expiresAt < Date.now()) {
      this.store.delete(key)
      return undefined
    }
    return entry.value
  }

  set(key: K, value: V): void {
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs })
  }

  has(key: K): boolean {
    return this.get(key) !== undefined
  }

  delete(key: K): boolean {
    return this.store.delete(key)
  }

  get size(): number {
    return this.store.size
  }

  entries(): IterableIterator<[K, V]> {
    const result: Array<[K, V]> = []
    const now = Date.now()
    for (const [k, entry] of this.store) {
      if (entry.expiresAt >= now) {
        result.push([k, entry.value])
      }
    }
    return result[Symbol.iterator]()
  }

  values(): IterableIterator<V> {
    const result: V[] = []
    const now = Date.now()
    for (const entry of this.store.values()) {
      if (entry.expiresAt >= now) {
        result.push(entry.value)
      }
    }
    return result[Symbol.iterator]()
  }

  keys(): IterableIterator<K> {
    const result: K[] = []
    const now = Date.now()
    for (const [k, entry] of this.store) {
      if (entry.expiresAt >= now) {
        result.push(k)
      }
    }
    return result[Symbol.iterator]()
  }

  touch(key: K): void {
    const entry = this.store.get(key)
    if (entry) {
      entry.expiresAt = Date.now() + this.ttlMs
    }
  }

  clear(): void {
    this.store.clear()
  }

  startAutoCleanup(): void {
    if (this.cleanupInterval) return
    this.cleanupInterval = setInterval(() => this.cleanup(), this.cleanupIntervalMs)
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref()
    }
  }

  stopAutoCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval)
      this.cleanupInterval = null
    }
  }

  cleanup(): number {
    const now = Date.now()
    let removed = 0
    for (const [k, entry] of this.store) {
      if (entry.expiresAt < now) {
        this.store.delete(k)
        removed++
      }
    }
    return removed
  }
}
