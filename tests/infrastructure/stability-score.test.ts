/**
 * ExecutionOS v2.3 — Stability score. Deterministic formula only.
 */

import { describe, it, expect } from 'vitest'
import {
  computeStabilityScore,
  computePolicyStability,
  computeDriftRate,
  getStabilitySignals,
} from '@/lib/observability/stability-score'

describe('stability-score', () => {
  it('computeStabilityScore is deterministic and in [0,1]', () => {
    const a = computeStabilityScore('verify', 0, 'aligned')
    const b = computeStabilityScore('verify', 0, 'aligned')
    expect(a).toBe(b)
    expect(a).toBeGreaterThanOrEqual(0)
    expect(a).toBeLessThanOrEqual(1)
  })

  it('computeStabilityScore diverged lowers score', () => {
    const aligned = computeStabilityScore('reliable', 5, 'aligned')
    const diverged = computeStabilityScore('reliable', 5, 'diverged')
    expect(diverged).toBeLessThan(aligned)
  })

  it('computePolicyStability proceed is 1', () => {
    expect(computePolicyStability('proceed')).toBe(1)
  })

  it('computePolicyStability reconcile is 0', () => {
    expect(computePolicyStability('reconcile')).toBe(0)
  })

  it('computeDriftRate caps at 1', () => {
    expect(computeDriftRate(30)).toBeLessThanOrEqual(1)
    expect(computeDriftRate(100)).toBe(1)
  })

  it('getStabilitySignals returns all three signals', () => {
    const s = getStabilitySignals('verify', 0, 'aligned', 'wait', 0)
    expect(s).toHaveProperty('stability_score')
    expect(s).toHaveProperty('policy_stability')
    expect(s).toHaveProperty('drift_rate')
    expect(typeof s.stability_score).toBe('number')
    expect(typeof s.policy_stability).toBe('number')
    expect(typeof s.drift_rate).toBe('number')
  })
})
