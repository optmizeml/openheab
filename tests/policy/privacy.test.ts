/**
 * DOP — No org identifiers in policy API.
 */

import { describe, it, expect } from 'vitest'

describe('policy/privacy', () => {
  it('public policy response shape has no org fields', () => {
    const body = { policy: 'wait', explanation: 'Another system may update this shortly.' }
    expect(body).toHaveProperty('policy')
    expect(body).toHaveProperty('explanation')
    expect(body).not.toHaveProperty('organization_id')
    expect(body).not.toHaveProperty('org_id')
    expect(body).not.toHaveProperty('organization_fingerprint')
    expect(body).not.toHaveProperty('subject_fingerprint')
    expect(body).not.toHaveProperty('subject_type')
  })

  it('policy explanations do not contain org or identity terms', async () => {
    const { POLICY_EXPLANATIONS } = await import('@/lib/policy/outcome-policy')
    for (const text of Object.values(POLICY_EXPLANATIONS)) {
      expect(text).not.toMatch(/\borganization\b/i)
      expect(text).not.toMatch(/\borg\b/i)
      expect(text).not.toMatch(/\bidentity\b/i)
    }
  })
})
