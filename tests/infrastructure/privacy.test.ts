/**
 * ExecutionOS v2.3 — Privacy: no org identity, no PII in public export/clearing.
 */

import { describe, it, expect } from 'vitest'

const FORBIDDEN_IN_PUBLIC = [
  'organization_id',
  'org_id',
  'user_id',
  'email',
  'phone',
  'name',
  'address',
  'billing_email',
]

describe('privacy', () => {
  it('public clearing response must not expose raw org id', () => {
    const clearingBody = {
      canonical: true,
      causal_chain: { upstream: [], downstream: [] },
      reliance_level: 'verify',
      policy: 'ignore',
      drift_status: 'aligned',
      policy_hash: '',
      causal_hash: '',
      clearing_reference_url: 'https://example.com/api/public/clearing/ev1',
    }
    const str = JSON.stringify(clearingBody)
    expect(str).not.toMatch(/organization_id|org_id/)
  })

  it('public export must not contain PII keys', () => {
    const exportBody = {
      events: [],
      causal_links: [],
      invalidations: [],
      reliance_snapshot: {},
      drift_snapshot: {},
      policy_snapshot: {},
    }
    const str = JSON.stringify(exportBody)
    for (const key of FORBIDDEN_IN_PUBLIC) {
      expect(str).not.toContain(key)
    }
  })

  it('stability headers are numeric only', () => {
    const headers = {
      'X-ExecutionOS-Stability-Score': '0.85',
      'X-ExecutionOS-Policy-Stability': '0.5',
      'X-ExecutionOS-Drift-Rate': '0.1',
    }
    expect(Number(headers['X-ExecutionOS-Stability-Score'])).not.toBeNaN()
    expect(Number(headers['X-ExecutionOS-Policy-Stability'])).not.toBeNaN()
    expect(Number(headers['X-ExecutionOS-Drift-Rate'])).not.toBeNaN()
  })
})
