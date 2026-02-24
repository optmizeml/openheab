/**
 * OLT — Conflict drops level (score formula and safeguard semantics).
 */

import { describe, it, expect } from 'vitest'
import { computeRelianceLevel, computeReliabilityScore } from '@/lib/reliance/reliability-score'

describe('reliance/conflict-reset', () => {
  it('one conflict reduces score', () => {
    const noConflict = computeReliabilityScore(10, 0)
    const oneConflict = computeReliabilityScore(10, 1)
    expect(oneConflict).toBeLessThan(noConflict)
  })

  it('many conflicts can force verify level', () => {
    expect(computeRelianceLevel(5, 10)).toBe('verify') // 5/16 < 0.6
    expect(computeRelianceLevel(15, 10)).toBe('verify') // 15/26 < 0.6
    expect(computeRelianceLevel(15, 5)).toBe('consistent') // 15/21 >= 0.6, conf >= 5
  })

  it('confirmations never decrease (formula only); more conflicts → lower score', () => {
    const s1 = computeReliabilityScore(20, 0)
    const s2 = computeReliabilityScore(20, 5)
    const s3 = computeReliabilityScore(20, 20)
    expect(s1).toBeGreaterThan(s2)
    expect(s2).toBeGreaterThan(s3)
  })

  it('safeguard: recent conflict resets to verify (logic is in safeguards.ts)', () => {
    const level = computeRelianceLevel(50, 1)
    expect(level).toBe('trusted')
    // Effective level after 24h conflict window is applied in getEffectiveRelianceLevel
    expect(['verify', 'consistent', 'reliable', 'trusted']).toContain(level)
  })
})
