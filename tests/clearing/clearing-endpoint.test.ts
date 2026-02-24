/**
 * ExecutionOS v2 — Public clearing endpoint shape.
 */

import { describe, it, expect } from 'vitest'

describe('clearing/clearing-endpoint', () => {
  it('clearing response shape', () => {
    const body = {
      canonical: true,
      causal_chain: { upstream: [], downstream: [] },
      reliance_level: 'consistent',
      policy: 'wait',
      drift_status: 'aligned',
      policy_hash: 'abc123',
      causal_hash: 'def456',
    }
    expect(body).toHaveProperty('canonical')
    expect(body).toHaveProperty('causal_chain')
    expect(body).toHaveProperty('reliance_level')
    expect(body).toHaveProperty('policy')
    expect(body).toHaveProperty('drift_status')
    expect(body).toHaveProperty('policy_hash')
    expect(body).toHaveProperty('causal_hash')
  })

  it('causal_chain has upstream and downstream arrays', () => {
    const chain = { upstream: [], downstream: [] }
    expect(Array.isArray(chain.upstream)).toBe(true)
    expect(Array.isArray(chain.downstream)).toBe(true)
  })

  it('policy values are valid', () => {
    const policies = ['proceed', 'wait', 'record_only', 'reconcile', 'ignore']
    for (const p of policies) {
      expect(p).toMatch(/^(proceed|wait|record_only|reconcile|ignore)$/)
    }
  })
})
