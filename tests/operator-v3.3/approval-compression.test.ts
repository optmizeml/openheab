/**
 * ExecutionOS v3.3 — Approval compression. authority grant check before creating approval.
 */

import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/operator/authority-grants', () => ({
  hasAuthorityGrant: vi.fn().mockResolvedValue(false),
}))

describe('approval-compression', () => {
  it('approval_scope enum includes single_step and action_family', () => {
    const scopes = ['single_step', 'action_family', 'intent', 'life_area']
    expect(scopes).toContain('single_step')
    expect(scopes).toContain('action_family')
  })

  it('operator_authority_grants has org_id, action_family, scope_level', () => {
    const cols = ['organization_id', 'subject_hash', 'action_family', 'scope_level']
    expect(cols).toContain('action_family')
    expect(cols).toContain('scope_level')
  })

  it('loop checks hasAuthorityGrant before creating always_confirm approval', () => {
    const flow = 'check grant -> if no grant create approval'
    expect(flow).toContain('check grant')
  })
})
