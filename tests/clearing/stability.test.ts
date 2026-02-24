/**
 * ExecutionOS v2 — Deterministic stability (same input → same output).
 */

import { describe, it, expect } from 'vitest'
import {
  determineOutcomePolicy,
  computePolicyHash,
  computeCausalChainHash,
  type OutcomePolicyContext,
} from '@/lib/policy/outcome-policy'

describe('clearing/stability', () => {
  it('policy is deterministic', () => {
    const context: OutcomePolicyContext = {
      drift_status: 'aligned',
      reliance_level: 'reliable',
      coordination_level: 'aligned',
      role: 'executor',
      causal_depth: 2,
      conflict_recent: false,
      canonical: true,
    }
    const a = determineOutcomePolicy(context)
    const b = determineOutcomePolicy(context)
    expect(a).toBe(b)
  })

  it('policy hash includes drift_status and causal_hash', () => {
    const h1 = computePolicyHash('subj1', 'aligned', 'reliable', 'aligned', 'executor', true, 'hash1')
    const h2 = computePolicyHash('subj1', 'diverged', 'reliable', 'aligned', 'executor', true, 'hash1')
    expect(h1).not.toBe(h2)
  })

  it('causal hash changes when links change', () => {
    const h1 = computeCausalChainHash([1, 2, 3])
    const h2 = computeCausalChainHash([1, 2, 4])
    expect(h1).not.toBe(h2)
  })

  it('same inputs produce same policy hash', () => {
    const h1 = computePolicyHash('subj1', 'aligned', 'reliable', 'aligned', 'executor', true, 'hash1')
    const h2 = computePolicyHash('subj1', 'aligned', 'reliable', 'aligned', 'executor', true, 'hash1')
    expect(h1).toBe(h2)
  })
})
