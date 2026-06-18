/**
 * 输出扫描器测试
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { OutputScanner, ScanDelegate } from '../output-scanner.js'

const alwaysPass: ScanDelegate = () => ({ pass: true })
const alwaysBlock: ScanDelegate = () => ({ pass: false, reason: 'blocked_word' })

describe('OutputScanner', () => {
  let scanner: OutputScanner

  beforeEach(() => {
    scanner = new OutputScanner(alwaysPass, { enabled: true })
  })

  describe('scanAsync', () => {
    it('should return original response immediately', () => {
      const response = '这是一段正常的输出'
      const result = scanner.scanAsync(response, 'session-1')
      expect(result).toBe(response)
    })

    it('should work when disabled', () => {
      const disabledScanner = new OutputScanner(alwaysPass, { enabled: false })
      const response = '测试输出'
      const result = disabledScanner.scanAsync(response, 'session-1')
      expect(result).toBe(response)
    })

    it('should trigger recall callback when issues found', async () => {
      const recalls: Array<{ sessionId: string; original: string; replacement: string }> = []

      const callbackScanner = new OutputScanner(alwaysBlock, {
        enabled: true,
        recallCallback: (sessionId, original, replacement) => {
          recalls.push({ sessionId, original, replacement })
        },
      })

      callbackScanner.scanAsync('敏感内容', 'session-1')

      await new Promise((r) => setTimeout(r, 10))

      expect(recalls.length).toBe(1)
      expect(recalls[0].sessionId).toBe('session-1')
      expect(recalls[0].replacement).toBeDefined()
    })

    it('should not trigger recall when content passes', async () => {
      const recalls: Array<{ sessionId: string; original: string; replacement: string }> = []

      const callbackScanner = new OutputScanner(alwaysPass, {
        enabled: true,
        recallCallback: (sessionId, original, replacement) => {
          recalls.push({ sessionId, original, replacement })
        },
      })

      callbackScanner.scanAsync('正常内容', 'session-1')

      await new Promise((r) => setTimeout(r, 10))

      expect(recalls.length).toBe(0)
    })
  })

  describe('scanSync', () => {
    it('should return original when no issues', () => {
      const response = '这是一段正常的输出'
      const result = scanner.scanSync(response)
      expect(result.original).toBe(response)
      expect(result.replaced).toBe(false)
    })

    it('should return replacement when issues found', () => {
      const blockScanner = new OutputScanner(alwaysBlock, { enabled: true })
      const response = '敏感内容'
      const result = blockScanner.scanSync(response)
      expect(result.original).toBe(response)
      expect(result.replaced).toBe(true)
      expect(result.replacement).toBeDefined()
      expect(result.reason).toBe('blocked_word')
    })

    it('should work when disabled', () => {
      const disabledScanner = new OutputScanner(alwaysPass, { enabled: false })
      const response = '测试输出'
      const result = disabledScanner.scanSync(response)
      expect(result.original).toBe(response)
      expect(result.replaced).toBe(false)
    })
  })

  describe('isFlagged', () => {
    it('should track flagged sessions', async () => {
      const blockScanner = new OutputScanner(alwaysBlock, { enabled: true })
      expect(blockScanner.isFlagged('session-1')).toBe(false)

      blockScanner.scanAsync('敏感内容', 'session-1')
      await new Promise((r) => setTimeout(r, 10))

      expect(blockScanner.isFlagged('session-1')).toBe(true)
    })
  })

  describe('clearFlag', () => {
    it('should clear flagged session', async () => {
      const blockScanner = new OutputScanner(alwaysBlock, { enabled: true })
      blockScanner.scanAsync('敏感内容', 'session-1')
      await new Promise((r) => setTimeout(r, 10))

      expect(blockScanner.isFlagged('session-1')).toBe(true)
      blockScanner.clearFlag('session-1')
      expect(blockScanner.isFlagged('session-1')).toBe(false)
    })
  })

  describe('setScanDelegate', () => {
    it('should update the scan delegate', () => {
      const scanner = new OutputScanner(alwaysPass, { enabled: true })
      expect(scanner.scanSync('test').replaced).toBe(false)

      scanner.setScanDelegate(alwaysBlock)
      expect(scanner.scanSync('test').replaced).toBe(true)
    })
  })
})
