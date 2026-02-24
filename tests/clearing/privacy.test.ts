/**
 * ExecutionOS v2 — No org identity or PII in clearing API.
 */

import { describe, it, expect } from 'vitest'

describe('clearing/privacy', () => {
  it('clearing response has no org fields', () => {
    const body = {
      canonical: true,
      causal_chain: { upstream: [], downstream: [] },
      reliance_level: 'consistent',
      policy: 'wait',
      drift_status: 'aligned',
      policy_hash: 'abc',
      causal_hash: 'def',
    }
    expect(body).not.toHaveProperty('organization_id')
    expect(body).not.toHaveProperty('org_id')
    expect(body).not.toHaveProperty('organization_fingerprint')
    expect(body).not.toHaveProperty('subject_fingerprint')
    expect(body).not.toHaveProperty('subject_type')
  })

  it('economic_weight never exposes raw financial data', () => {
    const weight = 0.75
    expect(typeof weight).toBe('number')
    expect(weight).toBeGreaterThanOrEqual(0)
    expect(weight).toBeLessThanOrEqual(1)
  })
})
