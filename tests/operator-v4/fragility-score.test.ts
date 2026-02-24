/**
 * ExecutionOS V4 — Fragility score. Deterministic. No ML.
 */

import { describe, it, expect } from 'vitest'
import { computeFragilityScore, isLowFragility, type FragilityInputs } from '@/lib/stability/fragility'

describe('fragility-score', () => {
  it('computeFragilityScore is deterministic', () => {
    const inputs: FragilityInputs = { drift_count_30d: 2, conflict_rate: 0.1, approval_frequency: 1 }
    expect(computeFragilityScore(inputs)).toBe(computeFragilityScore(inputs))
  })

  it('zero inputs yield zero score', () => {
    expect(computeFragilityScore({ drift_count_30d: 0, conflict_rate: 0, approval_frequency: 0 })).toBe(0)
  })

  it('isLowFragility below 0.2', () => {
    expect(isLowFragility(0.1)).toBe(true)
    expect(isLowFragility(0.25)).toBe(false)
  })
})
