/**
 * 输出异步扫描
 *
 * 先放行输出，异步检测问题后撤回替换
 */

export interface OutputScanResult {
  original: string
  replaced: boolean
  replacement?: string
  reason?: string
}

export interface OutputScanConfig {
  enabled: boolean
  recallCallback?: (sessionId: string, original: string, replacement: string) => void
}

export type ScanDelegate = (response: string) => { pass: boolean; reason?: string; matched?: string; pattern?: string }

/**
 * 输出扫描器
 */
export class OutputScanner {
  private scanDelegate: ScanDelegate
  private config: OutputScanConfig
  private flaggedSessions: Map<string, number> = new Map() // sessionId → timestamp
  private readonly FLAG_TTL = 3_600_000 // 1 hour

  constructor(scanDelegate: ScanDelegate, config: OutputScanConfig = { enabled: true }) {
    this.scanDelegate = scanDelegate
    this.config = config
  }

  /**
   * 更新扫描委托
   */
  setScanDelegate(delegate: ScanDelegate): void {
    this.scanDelegate = delegate
  }

  /**
   * 更新召回回调
   */
  setRecallCallback(callback: (sessionId: string, original: string, replacement: string) => void): void {
    this.config.recallCallback = callback
  }

  /**
   * 异步扫描输出
   */
  scanAsync(response: string, sessionId: string): string {
    if (!this.config.enabled) {
      return response
    }

    queueMicrotask(() => {
      try {
        const result = this.scanDelegate(response)

        if (!result.pass) {
          this.flaggedSessions.set(sessionId, Date.now())

          if (this.config.recallCallback) {
            const replacement = this.getReplacement(result.reason)
            this.config.recallCallback(sessionId, response, replacement)
          }
        }
      } catch (e) {
        console.error('[OutputScanner] Async scan error:', e)
      }
    })

    return response
  }

  /**
   * 同步扫描（阻塞）
   */
  scanSync(response: string): OutputScanResult {
    if (!this.config.enabled) {
      return { original: response, replaced: false }
    }

    const result = this.scanDelegate(response)

    if (!result.pass) {
      const replacement = this.getReplacement(result.reason)
      return {
        original: response,
        replaced: true,
        replacement,
        reason: result.reason,
      }
    }

    return { original: response, replaced: false }
  }

  /**
   * 检查会话是否被标记
   */
  isFlagged(sessionId: string): boolean {
    const ts = this.flaggedSessions.get(sessionId)
    if (!ts) return false
    if (Date.now() - ts > this.FLAG_TTL) {
      this.flaggedSessions.delete(sessionId)
      return false
    }
    return true
  }

  /**
   * 清除标记
   */
  clearFlag(sessionId: string): void {
    this.flaggedSessions.delete(sessionId)
  }

  cleanup(): void {
    const now = Date.now()
    for (const [id, ts] of this.flaggedSessions) {
      if (now - ts > this.FLAG_TTL) this.flaggedSessions.delete(id)
    }
  }

  private getReplacement(reason?: string): string {
    switch (reason) {
      case 'blocked_word':
        return '生成的内容包含敏感信息，已为您过滤。'
      case 'blocked_pattern':
        return '生成的内容需要调整，请重新提问。'
      case 'too_long':
        return '回复内容过长，已为您截断。'
      default:
        return '生成的内容需要调整，请稍后重试。'
    }
  }
}
