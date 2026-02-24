/**
 * ExecutionOS v2 — Policy precedence with drift_status.
 */

import { describe, it, expect } from 'vitest'
import {
  determineOutcomePolicy,
  type OutcomePolicyContext,
} from '@/lib/policy/outcome-policy'

function ctx(overrides: Partial<OutcomePolicyContext>): OutcomePolicyContext {
  return {
    drift_status: 'aligned',
    reliance_level: 'verify',
    coordination_level: 'isolated',
    role: 'observer',
    causal_depth: 1,
    conflict_recent: false,
    canonical: true,
    ...overrides,
  }
}

describe('clearing/policy-precedence', () => {
  it('IF drift_status = diverged → reconcile', () => {
    expect(determineOutcomePolicy(ctx({ drift_status: 'diverged', reliance_level: 'trusted', role: 'executor' }))).toBe('reconcile')
  })

  it('ELSE IF conflict_recent → reconcile', () => {
    expect(determineOutcomePolicy(ctx({ conflict_recent: true }))).toBe('reconcile')
  })

  it('ELSE IF reliance = trusted AND role = executor → proceed', () => {
    expect(determineOutcomePolicy(ctx({ reliance_level: 'trusted', role: 'executor' }))).toBe('proceed')
  })

  it('precedence: diverged overrides everything', () => {
    expect(determineOutcomePolicy(ctx({ drift_status: 'diverged', reliance_level: 'trusted', role: 'executor' }))).toBe('reconcile')
  })

  it('lagging does not force reconcile', () => {
    const policy = determineOutcomePolicy(ctx({ drift_status: 'lagging', reliance_level: 'trusted', role: 'executor' }))
    expect(policy).toBe('proceed')
  })
})
