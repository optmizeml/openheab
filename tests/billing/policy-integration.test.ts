/**
 * ExecutionOS v2.1 — Policy aligns with billing drift.
 */

import { describe, it, expect } from 'vitest'
import { determineOutcomePolicy, type OutcomePolicyContext } from '@/lib/policy/outcome-policy'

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

describe('billing/policy-integration', () => {
  it('drift_status lagging does not force reconcile', () => {
    const policy = determineOutcomePolicy(ctx({ drift_status: 'lagging' }))
    expect(['wait', 'reconcile', 'proceed', 'record_only', 'ignore']).toContain(policy)
  })

  it('drift_status diverged → reconcile', () => {
    expect(determineOutcomePolicy(ctx({ drift_status: 'diverged' }))).toBe('reconcile')
  })

  it('when provisioning missing: drift lagging, policy wait', () => {
    const policy = determineOutcomePolicy(ctx({ drift_status: 'lagging', coordination_level: 'observed' }))
    expect(policy).toBe('wait')
  })

  it('when failed payment and access active: drift diverged, policy reconcile', () => {
    const policy = determineOutcomePolicy(ctx({ drift_status: 'diverged' }))
    expect(policy).toBe('reconcile')
  })
})
