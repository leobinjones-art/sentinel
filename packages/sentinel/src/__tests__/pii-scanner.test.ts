/**
 * PII 检测与脱敏测试
 */

import { describe, it, expect } from 'vitest'
import { detectPII, redactPII } from '../pii-scanner.js'
import { Sentinel } from '../index.js'

describe('PII Scanner', () => {
  describe('detectPII', () => {
    it('should detect CN phone numbers', () => {
      const text = '请拨打13812345678联系我'
      const entities = detectPII(text)
      const phone = entities.find(e => e.type === 'cn_phone')
      expect(phone).toBeDefined()
      expect(phone?.value).toBe('13812345678')
    })

    it('should detect email addresses', () => {
      const text = '发送邮件到 test@example.com 谢谢'
      const entities = detectPII(text)
      const email = entities.find(e => e.type === 'email')
      expect(email).toBeDefined()
      expect(email?.value).toBe('test@example.com')
    })

    it('should detect CN ID card numbers', () => {
      const text = '身份证号：110101199003072236'
      const entities = detectPII(text)
      const idCard = entities.find(e => e.type === 'cn_id_card')
      expect(idCard).toBeDefined()
    })

    it('should not flag normal numbers as phone', () => {
      const text = '订单号是1234567890'
      const entities = detectPII(text)
      const phone = entities.find(e => e.type === 'cn_phone')
      // 1234567890 starts with 1 but second digit is 2, not in [3-9]
      expect(phone).toBeUndefined()
    })

    it('should detect multiple PII types in one text', () => {
      const text = '张三的电话是13912345678，邮箱是zhangsan@test.com'
      const entities = detectPII(text)
      expect(entities.length).toBeGreaterThanOrEqual(2)
      const types = entities.map(e => e.type)
      expect(types).toContain('cn_phone')
      expect(types).toContain('email')
    })

    it('should respect types filter', () => {
      const text = '电话13912345678，邮箱test@example.com'
      const entities = detectPII(text, ['cn_phone'])
      expect(entities.length).toBe(1)
      expect(entities[0].type).toBe('cn_phone')
    })

    it('should return empty for clean text', () => {
      const text = '今天天气很好，适合出去散步'
      const entities = detectPII(text)
      expect(entities.length).toBe(0)
    })
  })

  describe('redactPII', () => {
    it('should mask phone numbers', () => {
      const text = '电话13812345678'
      const entities = detectPII(text)
      const result = redactPII(text, entities, { mode: 'mask' })
      expect(result).toContain('138****5678')
      expect(result).not.toContain('13812345678')
    })

    it('should mask email addresses', () => {
      const text = '邮箱test@example.com'
      const entities = detectPII(text)
      const result = redactPII(text, entities, { mode: 'mask' })
      expect(result).not.toContain('test@example.com')
      expect(result).toContain('***@example.com')
    })

    it('should replace with type labels', () => {
      const text = '电话13812345678'
      const entities = detectPII(text)
      const result = redactPII(text, entities, { mode: 'replace' })
      expect(result).toContain('[REDACTED_CN_PHONE]')
    })

    it('should remove PII completely', () => {
      const text = '电话13812345678'
      const entities = detectPII(text)
      const result = redactPII(text, entities, { mode: 'remove' })
      expect(result).not.toContain('13812345678')
      expect(result).toBe('电话')
    })

    it('should handle multiple PII entities', () => {
      const text = '张三电话13912345678邮箱test@example.com'
      const entities = detectPII(text)
      const result = redactPII(text, entities, { mode: 'mask' })
      expect(result).not.toContain('13912345678')
      expect(result).not.toContain('test@example.com')
    })
  })

  describe('Sentinel.scanPII', () => {
    it('should detect PII via Sentinel API', () => {
      const sentinel = new Sentinel()
      const entities = sentinel.scanPII('电话13812345678')
      expect(entities.length).toBeGreaterThan(0)
    })

    it('should redact PII via Sentinel API', () => {
      const sentinel = new Sentinel()
      const text = '电话13812345678'
      const entities = sentinel.scanPII(text)
      const redacted = sentinel.redactPII(text, entities)
      expect(redacted).not.toContain('13812345678')
    })
  })
})
