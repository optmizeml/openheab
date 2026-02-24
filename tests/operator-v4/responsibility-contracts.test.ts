/**
 * ExecutionOS V4 — Responsibility contracts. Persistent. Goals/intents derived.
 */

import { describe, it, expect } from 'vitest'
import {
  createResponsibilityContract,
  listContractsForOrg,
  revokeContract,
  deriveGoalsFromContract,
  type ResponsibilityContractRow,
  type ScopeType,
  type AuthorityLevel,
} from '@/lib/contracts/contracts-engine'

describe('responsibility-contracts', () => {
  it('deriveGoalsFromContract returns deterministic goal definitions', () => {
    const contract = {
      id: 'c1',
      organization_id: 'org1',
      scope_type: 'subject' as ScopeType,
      scope_hash: 'h1',
      authority_level: 'maintain' as AuthorityLevel,
      auto_authority: false,
      escalation_mode: 'notify' as const,
      active: true,
      created_at: '',
      updated_at: '',
    } as ResponsibilityContractRow
    const defs = deriveGoalsFromContract(contract)
    expect(Array.isArray(defs)).toBe(true)
    expect(defs.length).toBeGreaterThan(0)
    expect(defs[0].compiled.goal_type).toBeDefined()
    expect(defs[0].compiled.life_area).toBeDefined()
    expect(defs[0].compiled.required_intent_templates).toBeDefined()
  })

  it('createResponsibilityContract and listContractsForOrg and revokeContract are exported', () => {
    expect(typeof createResponsibilityContract).toBe('function')
    expect(typeof listContractsForOrg).toBe('function')
    expect(typeof revokeContract).toBe('function')
  })

  it('authority_level monitor maps to goal definition', () => {
    const contract = {
      id: 'c2',
      organization_id: 'org2',
      scope_type: 'life_area' as ScopeType,
      scope_hash: 'h2',
      authority_level: 'monitor' as AuthorityLevel,
      auto_authority: false,
      escalation_mode: 'none' as const,
      active: true,
      created_at: '',
      updated_at: '',
    } as ResponsibilityContractRow
    const defs = deriveGoalsFromContract(contract)
    expect(defs[0].description).toContain('Monitor')
  })
})
