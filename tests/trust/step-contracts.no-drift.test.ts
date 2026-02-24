/**
 * Step contracts: browser steps ALWAYS emit a contract with preconditions and requiredProof.
 * TRUST: no execution without contract; preconditions prevent drift.
 */

import { describe, it, expect } from 'vitest'
import { buildStepContract, checkPreconditions } from '@/lib/executeos/step-contracts'
import type { PlanStepCanonical } from '@/lib/executeos/types/canonical'

describe('Step contracts no drift', () => {
  it('browser step emits contract with preconditions and requiredProof', () => {
    const step: PlanStepCanonical = {
      id: 's1',
      title: 'Fill form on website',
      description: 'Submit the contact form',
      kind: 'external_action',
      risk: 'medium',
      requiresApproval: false,
      action: { type: 'OPEN_WORLD', payload: {} },
    }
    const resolution = { method: 'browser' as const }
    const contract = buildStepContract(step, resolution, 'execute')
    expect(contract.type).toBe('BROWSER')
    expect(contract.preconditions).toContain('paired_browser')
    expect(contract.preconditions).toContain('has_introspection')
    expect(contract.requiredProof.length).toBeGreaterThanOrEqual(1)
    expect(contract.requiredProof.some((p) => p.type === 'url')).toBe(true)
    expect(contract.requiredProof.some((p) => p.type === 'screenshot')).toBe(true)
    expect(contract.successCriteria).toBeDefined()
    expect(contract.failureRecovery).toBeDefined()
  })

  it('checkPreconditions returns paired_browser when not paired', () => {
    const contract = buildStepContract(
      { id: 's1', title: 'Open page', kind: 'external_action', risk: 'low', requiresApproval: false, action: { type: 'OPEN_WORLD', payload: {} } },
      { method: 'browser' },
      'execute'
    )
    const missing = checkPreconditions(contract, { pairedBrowser: false, hasIntrospection: false })
    expect(missing).toContain('paired_browser')
    expect(missing).toContain('has_introspection')
  })

  it('checkPreconditions returns empty when paired and has introspection', () => {
    const contract = buildStepContract(
      { id: 's1', title: 'Open page', kind: 'external_action', risk: 'low', requiresApproval: false, action: { type: 'OPEN_WORLD', payload: {} } },
      { method: 'browser' },
      'execute'
    )
    const missing = checkPreconditions(contract, { pairedBrowser: true, hasIntrospection: true })
    expect(missing).toEqual([])
  })

  it('native step contract has no browser preconditions', () => {
    const step: PlanStepCanonical = {
      id: 's2',
      title: 'Draft email',
      kind: 'cognitive',
      risk: 'low',
      requiresApproval: false,
      action: { type: 'content.generate', payload: {} },
    }
    const contract = buildStepContract(step, { method: 'native', capability: 'content.generate' }, 'execute')
    expect(contract.type).toBe('NATIVE')
    expect(contract.preconditions).toEqual([])
    expect(contract.requiredProof.length).toBeGreaterThanOrEqual(0)
  })
})
