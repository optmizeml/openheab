/**
 * OLT — verify → trusted progression.
 */

import { describe, it, expect } from 'vitest'
import { computeRelianceLevel, computeReliabilityScore } from '@/lib/reliance/reliability-score'

describe('reliance/upgrade', () => {
  it('starts at verify', () => {
    expect(computeRelianceLevel(0, 0)).toBe('verify')
    expect(computeRelianceLevel(3, 1)).toBe('verify')
  })

  it('progresses verify → consistent with confirmations and score', () => {
    expect(computeRelianceLevel(5, 0)).toBe('consistent')
    expect(computeReliabilityScore(5, 0)).toBeGreaterThanOrEqual(0.6)
  })

  it('progresses consistent → reliable', () => {
    expect(computeRelianceLevel(15, 0)).toBe('reliable')
    expect(computeReliabilityScore(15, 0)).toBeGreaterThanOrEqual(0.85)
  })

  it('progresses reliable → trusted', () => {
    expect(computeRelianceLevel(40, 0)).toBe('trusted')
    expect(computeReliabilityScore(40, 0)).toBeGreaterThanOrEqual(0.95)
  })

  it('conflicts lower score but level can stay or drop', () => {
    expect(computeRelianceLevel(40, 1)).toBe('trusted') // 40/42 still >= 0.95
    expect(computeRelianceLevel(15, 5)).toBe('consistent') // 15/21 < 0.85
  })
})
