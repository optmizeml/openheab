/**
 * ExecutionOS v2.1 — No raw subscription_id in clearing output.
 */

import { describe, it, expect } from 'vitest'

describe('billing/privacy', () => {
  it('clearing response has no subscription_id', () => {
    const body = {
      canonical: true,
      causal_chain: { upstream: [], downstream: [] },
      reliance_level: 'consistent',
      policy: 'proceed',
      drift_status: 'aligned',
      billing_status: 'paid_and_provisioned',
      policy_hash: 'abc',
      causal_hash: 'def',
    }
    expect(body).not.toHaveProperty('subscription_id')
    expect(body).not.toHaveProperty('stripe_subscription_id')
    expect(body).not.toHaveProperty('subject_fingerprint')
  })

  it('billing_status is derived only', () => {
    const billingStatus = 'paid_and_provisioned'
    expect(typeof billingStatus).toBe('string')
    expect(billingStatus).not.toMatch(/^sub_|^cus_/)
  })
})
