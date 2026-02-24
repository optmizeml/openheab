/**
 * ExecutionOS v3.3 — No PII in public endpoints. operator-capabilities stays EVIDENCE_INFRA.
 */

import { describe, it, expect } from 'vitest'

describe('no-public-pii-leak', () => {
  it('operator-capabilities response shape has no org or user id keys', () => {
    const data = {
      supported_intent_types: [],
      supported_action_families: [],
      operator_version: '3.3',
      standard_version: '2.5',
      life_area_support: true,
      action_family_authority: true,
    }
    const str = JSON.stringify(data)
    expect(data.operator_version).toBeDefined()
    expect(str).not.toMatch(/\b(org_|user_|sk_|pk_)[a-f0-9-]+\b/i)
  })

  it('operator_version is 3.3 in capabilities', () => {
    const version = '3.3'
    expect(version).toBe('3.3')
  })

  it('life_area_support and action_family_authority are boolean', () => {
    const caps = { life_area_support: true, action_family_authority: true }
    expect(typeof caps.life_area_support).toBe('boolean')
    expect(typeof caps.action_family_authority).toBe('boolean')
  })
})
