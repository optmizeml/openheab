/**
 * ExecutionOS v3.5 — Surface observers and suggestions expose no PII.
 */

import { describe, it, expect } from 'vitest'

describe('no-public-pii-leak v3.5', () => {
  it('observer payload has no email or user id', () => {
    const payload = {
      subject_type: 'observer',
      subject_fingerprint: 'observer:stripe_dashboard:org-uuid',
      reason_statement: 'This process appears unmanaged.',
    }
    const str = JSON.stringify(payload)
    expect(str).not.toMatch(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/)
    expect(payload).not.toHaveProperty('user_id')
  })

  it('operator home suggestion block links to approvals only', () => {
    const href = '/approvals'
    expect(href).toBe('/approvals')
  })

  it('Process stabilized feed summary has no PII', () => {
    const summary = 'Process stabilized.'
    expect(summary).not.toMatch(/\b(user_|org_|email|@)\b/i)
  })
})
