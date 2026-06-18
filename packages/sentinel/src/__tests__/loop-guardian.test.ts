/**
 * 循环检测测试
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { LoopGuardian } from '../loop-guardian.js'

describe('LoopGuardian', () => {
  let guardian: LoopGuardian

  beforeEach(() => {
    guardian = new LoopGuardian()
  })

  describe('recordToolCall', () => {
    it('should record tool calls', () => {
      guardian.recordToolCall('s1', 'read_file', { path: '/test' })
      guardian.recordToolCall('s1', 'write_file', { path: '/out' })
      expect(guardian.getStepCount('s1')).toBe(2)
    })

    it('should track different sessions independently', () => {
      guardian.recordToolCall('s1', 'tool_a', {})
      guardian.recordToolCall('s2', 'tool_b', {})
      expect(guardian.getStepCount('s1')).toBe(1)
      expect(guardian.getStepCount('s2')).toBe(1)
    })
  })

  describe('checkLoop - repeated_tool_call', () => {
    it('should detect repeated identical tool calls', () => {
      guardian.recordToolCall('s1', 'read_file', { path: '/same' })
      guardian.recordToolCall('s1', 'read_file', { path: '/same' })

      const result = guardian.checkLoop('s1')
      expect(result.isLoop).toBe(false)

      guardian.recordToolCall('s1', 'read_file', { path: '/same' })
      const result2 = guardian.checkLoop('s1')
      expect(result2.isLoop).toBe(true)
      expect(result2.reasons).toContain('repeated_tool_call')
    })

    it('should not flag different tool calls', () => {
      guardian.recordToolCall('s1', 'read_file', { path: '/a' })
      guardian.recordToolCall('s1', 'write_file', { path: '/b' })
      guardian.recordToolCall('s1', 'search', { query: 'test' })

      const result = guardian.checkLoop('s1')
      expect(result.isLoop).toBe(false)
    })

    it('should not flag same tool with different args', () => {
      guardian.recordToolCall('s1', 'read_file', { path: '/a' })
      guardian.recordToolCall('s1', 'read_file', { path: '/b' })
      guardian.recordToolCall('s1', 'read_file', { path: '/c' })

      const result = guardian.checkLoop('s1')
      expect(result.isLoop).toBe(false)
    })
  })

  describe('checkLoop - no_progress', () => {
    it('should detect no progress', () => {
      guardian.recordToolCall('s1', 'tool', {}) // need at least one tool call
      for (let i = 0; i < 5; i++) {
        guardian.recordProgress('s1', 30)
      }

      const result = guardian.checkLoop('s1')
      expect(result.isLoop).toBe(true)
      expect(result.reasons).toContain('no_progress')
    })

    it('should not flag when progress is increasing', () => {
      guardian.recordToolCall('s1', 'tool', {})
      for (let i = 0; i < 5; i++) {
        guardian.recordProgress('s1', i * 20)
      }

      const result = guardian.checkLoop('s1')
      expect(result.reasons).not.toContain('no_progress')
    })
  })

  describe('checkLoop - max_steps_exceeded', () => {
    it('should detect max steps exceeded', () => {
      for (let i = 0; i < 50; i++) {
        guardian.recordToolCall('s1', `tool_${i % 5}`, { step: i })
      }

      const result = guardian.checkLoop('s1')
      expect(result.isLoop).toBe(true)
      expect(result.reasons).toContain('max_steps_exceeded')
    })

    it('should use custom maxSteps config', () => {
      const customGuardian = new LoopGuardian({ maxSteps: 5 })
      for (let i = 0; i < 5; i++) {
        customGuardian.recordToolCall('s1', `tool_${i}`, {})
      }

      const result = customGuardian.checkLoop('s1')
      expect(result.reasons).toContain('max_steps_exceeded')
    })
  })

  describe('checkLoop - output_inflation', () => {
    it('should detect output inflation', () => {
      guardian.recordToolCall('s1', 'tool', {})
      guardian.recordOutput('s1', 500_001)

      const result = guardian.checkLoop('s1')
      expect(result.isLoop).toBe(true)
      expect(result.reasons).toContain('output_inflation')
    })

    it('should use custom maxOutputChars config', () => {
      const customGuardian = new LoopGuardian({ maxOutputChars: 100 })
      customGuardian.recordToolCall('s1', 'tool', {})
      customGuardian.recordOutput('s1', 101)

      const result = customGuardian.checkLoop('s1')
      expect(result.reasons).toContain('output_inflation')
    })
  })

  describe('reset', () => {
    it('should reset session state', () => {
      guardian.recordToolCall('s1', 'tool', {})
      guardian.recordProgress('s1', 50)
      guardian.reset('s1')

      expect(guardian.getStepCount('s1')).toBe(0)
      const result = guardian.checkLoop('s1')
      expect(result.isLoop).toBe(false)
    })
  })

  describe('clear', () => {
    it('should clear all sessions', () => {
      guardian.recordToolCall('s1', 'tool', {})
      guardian.recordToolCall('s2', 'tool', {})
      guardian.clear()

      expect(guardian.getStepCount('s1')).toBe(0)
      expect(guardian.getStepCount('s2')).toBe(0)
    })
  })

  describe('edge cases', () => {
    it('should return no loop for unknown session', () => {
      const result = guardian.checkLoop('unknown')
      expect(result.isLoop).toBe(false)
      expect(result.reasons).toEqual([])
    })

    it('should accumulate output across multiple calls', () => {
      guardian.recordToolCall('s1', 'tool', {})
      guardian.recordOutput('s1', 250_000)
      guardian.recordOutput('s1', 250_001)

      const result = guardian.checkLoop('s1')
      expect(result.reasons).toContain('output_inflation')
    })

    it('should detect multiple loop reasons simultaneously', () => {
      // Repeated calls + max steps
      const customGuardian = new LoopGuardian({ maxSteps: 3, repeatThreshold: 3 })
      customGuardian.recordToolCall('s1', 'tool', { x: 1 })
      customGuardian.recordToolCall('s1', 'tool', { x: 1 })
      customGuardian.recordToolCall('s1', 'tool', { x: 1 })

      const result = customGuardian.checkLoop('s1')
      expect(result.reasons.length).toBeGreaterThanOrEqual(2)
      expect(result.reasons).toContain('repeated_tool_call')
      expect(result.reasons).toContain('max_steps_exceeded')
    })
  })
})
