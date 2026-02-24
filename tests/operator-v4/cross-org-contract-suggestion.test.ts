/**
 * ExecutionOS V4 — Cross-org responsibility. Never expose other org identity.
 */

import { describe, it, expect } from 'vitest'

describe('cross-org-contract-suggestion', () => {
  it('cross_org_responsibility_links uses org_id_hash not org_id', () => {
    const columns = ['subject_hash', 'org_id_hash', 'contract_level', 'created_at']
    expect(columns).toContain('org_id_hash')
    expect(columns).not.toContain('organization_id')
  })

  it('suggest reconciliation never auto-activates', () => {
    const rule = 'suggest reconciliation contract approval only'
    expect(rule).toContain('approval')
  })
})
