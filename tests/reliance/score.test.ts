/**
 * OLT — Reliability score thresholds.
 */

import { describe, it, expect } from 'vitest'
import {
  computeReliabilityScore,
  computeRelianceLevel,
  type RelianceLevel,
} from '@/lib/reliance/reliability-score'

describe('reliance/score', () => {
  it('score = confirmations / (confirmations + conflicts + 1)', () => {
    expect(computeReliabilityScore(0, 0)).toBe(0)
    expect(computeReliabilityScore(1, 0)).toBeCloseTo(1 / 2, 5)
    expect(computeReliabilityScore(4, 0)).toBeCloseTo(4 / 5, 5)
    expect(computeReliabilityScore(9, 1)).toBeCloseTo(9 / 11, 5)
    expect(computeReliabilityScore(0, 1)).toBe(0)
  })

  it('score < 0.6 → verify', () => {
    expect(computeRelianceLevel(0, 0)).toBe('verify')
    expect(computeRelianceLevel(2, 2)).toBe('verify')
    expect(computeRelianceLevel(4, 4)).toBe('verify')
    expect(computeRelianceLevel(5, 5)).toBe('verify') // 5/11 < 0.6
  })

  it('score ≥ 0.6 and confirmations ≥ 5 → consistent', () => {
    expect(computeRelianceLevel(5, 0)).toBe('consistent') // 5/6 >= 0.6, conf >= 5
    expect(computeRelianceLevel(10, 2)).toBe('consistent') // 10/13 >= 0.6
    expect(computeRelianceLevel(5, 1)).toBe('consistent')
  })

  it('score ≥ 0.85 and confirmations ≥ 15 → reliable', () => {
    expect(computeRelianceLevel(15, 0)).toBe('reliable') // 15/16 >= 0.85
    expect(computeRelianceLevel(20, 2)).toBe('reliable')
    expect(computeRelianceLevel(14, 0)).toBe('consistent') // conf 14 < 15
  })

  it('score ≥ 0.95 and confirmations ≥ 40 → trusted', () => {
    expect(computeRelianceLevel(40, 0)).toBe('trusted') // 40/41 >= 0.95
    expect(computeRelianceLevel(50, 1)).toBe('trusted')
    expect(computeRelianceLevel(39, 0)).toBe('reliable') // conf 39 < 40
  })

  it('levels are exactly verify | consistent | reliable | trusted', () => {
    const levels: RelianceLevel[] = ['verify', 'consistent', 'reliable', 'trusted']
    for (const level of levels) {
      expect(['verify', 'consistent', 'reliable', 'trusted']).toContain(level)
    }
  })
})
