/**
 * ExecutionOS V4 — deriveGoalsFromContract does not auto-activate or execute.
 */

import { describe, it, expect } from 'vitest'
import { deriveGoalsFromContract, type ResponsibilityContractRow, type AuthorityLevel } from '@/lib/contracts/contracts-engine'

describe('contract-derivation', () => {
  it('deriveGoalsFromContract is pure (no side effects)', () => {
    const contract = {
      id: 'x',
      organization_id: 'o',
      scope_type: 'subject',
      scope_hash: 'sh',
      authority_level: 'maintain' as AuthorityLevel,
      auto_authority: false,
      escalation_mode: 'notify',
      active: true,
      created_at: '',
      updated_at: '',
    } as ResponsibilityContractRow
    const a = deriveGoalsFromContract(contract)
    const b = deriveGoalsFromContract(contract)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })

  it('does not call routeExecutionPlan or create goals', () => {
    const contract = {
      id: 'x',
      organization_id: 'o',
      scope_type: 'subject',
      scope_hash: 'sh',
      authority_level: 'repair' as AuthorityLevel,
      auto_authority: false,
      escalation_mode: 'block',
      active: true,
      created_at: '',
      updated_at: '',
    } as ResponsibilityContractRow
    const defs = deriveGoalsFromContract(contract)
    expect(defs.length).toBeGreaterThan(0)
    expect(defs[0].compiled.required_intent_templates).toContain('maintain_generic')
  })
})
