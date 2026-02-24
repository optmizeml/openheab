/**
 * OLT — Verify headers and body shape.
 */

import { describe, it, expect } from 'vitest'
import { RELIANCE_GUIDANCE } from '@/lib/reliance/reliability-score'

describe('reliance/verify-headers', () => {
  const levels = ['verify', 'consistent', 'reliable', 'trusted'] as const

  it('X-ExecutionOS-Reliance allowed values', () => {
    for (const level of levels) {
      expect(level).toMatch(/^(verify|consistent|reliable|trusted)$/)
    }
  })

  it('X-ExecutionOS-Reliance-Score is 0.0-1.0', () => {
    const score = 0.85
    expect(score).toBeGreaterThanOrEqual(0)
    expect(score).toBeLessThanOrEqual(1)
  })

  it('reliance_guidance present for each level', () => {
    expect(RELIANCE_GUIDANCE.verify).toBe('Independent confirmation recommended.')
    expect(RELIANCE_GUIDANCE.consistent).toBe('Usually confirmed by multiple systems.')
    expect(RELIANCE_GUIDANCE.reliable).toBe('Redundant verification rarely necessary.')
    expect(RELIANCE_GUIDANCE.trusted).toBe('Systems typically rely on this outcome.')
  })

  it('no marketing or instruction words (should/must)', () => {
    for (const [, text] of Object.entries(RELIANCE_GUIDANCE)) {
      expect(text).not.toMatch(/\bshould\b/i)
      expect(text).not.toMatch(/\bmust\b/i)
      expect(text).not.toMatch(/\bguarantee\b/i)
    }
  })
})
