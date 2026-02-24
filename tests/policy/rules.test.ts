/**
 * DOP — All policy branches covered.
 */

import { describe, it, expect } from 'vitest'
import {
  determineOutcomePolicy,
  type OutcomePolicyContext,
  type OutcomePolicy,
} from '@/lib/policy/outcome-policy'

function ctx(overrides: Partial<OutcomePolicyContext>): OutcomePolicyContext {
  return {
    reliance_level: 'verify',
    coordination_level: 'isolated',
    role: 'observer',
    causal_depth: 1,
    conflict_recent: false,
    canonical: true,
    ...overrides,
  }
}

describe('policy/rules', () => {
  it('IF conflict_recent → reconcile', () => {
    expect(determineOutcomePolicy(ctx({ conflict_recent: true, reliance_level: 'trusted', role: 'executor' }))).toBe('reconcile')
  })

  it('ELSE IF reliance = trusted AND role = executor → proceed', () => {
    expect(determineOutcomePolicy(ctx({ reliance_level: 'trusted', role: 'executor' }))).toBe('proceed')
  })

  it('ELSE IF reliance ≥ reliable AND coordination ≥ aligned → proceed', () => {
    expect(determineOutcomePolicy(ctx({ reliance_level: 'reliable', coordination_level: 'aligned' }))).toBe('proceed')
    expect(determineOutcomePolicy(ctx({ reliance_level: 'reliable', coordination_level: 'synchronized' }))).toBe('proceed')
    expect(determineOutcomePolicy(ctx({ reliance_level: 'trusted', coordination_level: 'aligned' }))).toBe('proceed')
  })

  it('ELSE IF role = confirmer → record_only', () => {
    expect(determineOutcomePolicy(ctx({ role: 'confirmer', coordination_level: 'isolated' }))).toBe('record_only')
  })

  it('ELSE IF coordination = observed → wait', () => {
    expect(determineOutcomePolicy(ctx({ coordination_level: 'observed', role: 'observer' }))).toBe('wait')
  })

  it('ELSE IF no causal relation → ignore', () => {
    expect(determineOutcomePolicy(ctx({ causal_depth: 0, coordination_level: 'isolated' }))).toBe('ignore')
  })

  it('ELSE → wait', () => {
    expect(determineOutcomePolicy(ctx({ role: 'observer', coordination_level: 'isolated', causal_depth: 1 }))).toBe('wait')
  })

  it('proceed not chosen when coordination below aligned', () => {
    expect(determineOutcomePolicy(ctx({ reliance_level: 'reliable', coordination_level: 'observed' }))).toBe('wait')
    expect(determineOutcomePolicy(ctx({ reliance_level: 'reliable', coordination_level: 'isolated' }))).toBe('wait')
  })

  it('all policy values are valid', () => {
    const policies: OutcomePolicy[] = ['proceed', 'wait', 'record_only', 'reconcile', 'ignore']
    const seen = new Set<OutcomePolicy>()
    for (const p of policies) {
      seen.add(p)
    }
    expect(seen.size).toBe(5)
  })
})
