/**
 * DOP — Same inputs → same policy (deterministic).
 */

import { describe, it, expect } from 'vitest'
import {
  determineOutcomePolicy,
  computePolicyHash,
  type OutcomePolicyContext,
} from '@/lib/policy/outcome-policy'

describe('policy/stability', () => {
  it('same context produces same policy', () => {
    const context: OutcomePolicyContext = {
      reliance_level: 'consistent',
      coordination_level: 'observed',
      role: 'observer',
      causal_depth: 2,
      conflict_recent: false,
      canonical: true,
    }
    const a = determineOutcomePolicy(context)
    const b = determineOutcomePolicy(context)
    expect(a).toBe(b)
  })

  it('policy hash is deterministic', () => {
    const h1 = computePolicyHash('subj1', 'reliable', 'aligned', 'executor', true)
    const h2 = computePolicyHash('subj1', 'reliable', 'aligned', 'executor', true)
    expect(h1).toBe(h2)
  })

  it('different inputs produce different hash', () => {
    const h1 = computePolicyHash('subj1', 'reliable', 'aligned', 'executor', true)
    const h2 = computePolicyHash('subj2', 'reliable', 'aligned', 'executor', true)
    const h3 = computePolicyHash('subj1', 'verify', 'aligned', 'executor', true)
    expect(h1).not.toBe(h2)
    expect(h1).not.toBe(h3)
  })

  it('policy is pure (no side effects)', () => {
    const context: OutcomePolicyContext = {
      reliance_level: 'trusted',
      coordination_level: 'synchronized',
      role: 'executor',
      causal_depth: 0,
      conflict_recent: false,
      canonical: true,
    }
    for (let i = 0; i < 10; i++) {
      expect(determineOutcomePolicy(context)).toBe('proceed')
    }
  })
})
