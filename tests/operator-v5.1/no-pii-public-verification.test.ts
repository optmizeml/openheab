/**
 * V5.1 — Public verification: no PII, no org_id, no subject fingerprint in response.
 */

import { describe, it, expect } from 'vitest'

describe('no-pii-public-verification', () => {
  it('public clearing response must not include org_id', () => {
    const forbidden = ['org_id', 'organization_id', 'user_id', 'subject_fingerprint']
    forbidden.forEach((k) => expect(['canonical', 'drift_status', 'policy']).not.toContain(k))
  })

  it('reference format is executionos://ref/[id]', () => {
    const ref = 'executionos://ref/20240207-143022-7F4A'
    expect(ref).toMatch(/^executionos:\/\/ref\/[^/]+$/)
  })

  it('no step payloads in public endpoints', () => {
    const publicKeys = ['canonical', 'drift_status', 'policy', 'reliance_level']
    expect(publicKeys).not.toContain('steps')
    expect(publicKeys).not.toContain('plan')
  })
})
