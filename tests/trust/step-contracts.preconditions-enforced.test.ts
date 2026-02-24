/**
 * Step contracts: every step has contract; preconditions enforced; if missing, pause with reason + nextStep.
 */

import { describe, it, expect } from 'vitest'
import { buildStepContract, checkPreconditions, type StepContract } from '@/lib/executeos/step-contracts'
import type { PlanStepCanonical } from '@/lib/executeos/types/canonical'

describe('Step contracts preconditions enforced', () => {
  const step: PlanStepCanonical = {
    id: 's1',
    title: 'Submit form',
    description: 'Submit the form on the page',
    kind: 'external_action',
    risk: 'medium',
    requiresApproval: false,
    action: { type: 'OPEN_WORLD', payload: {} },
  }

  it('browser resolution produces contract with preconditions paired_browser and has_introspection', () => {
    const contract = buildStepContract(step, { method: 'browser' }, 'execute')
    expect(contract.preconditions).toContain('paired_browser')
    expect(contract.preconditions).toContain('has_introspection')
    expect(contract.type).toBe('BROWSER')
  })

  it('checkPreconditions returns missing when pairedBrowser false', () => {
    const contract = buildStepContract(step, { method: 'browser' }, 'execute')
    const missing = checkPreconditions(contract, { pairedBrowser: false, hasIntrospection: true })
    expect(missing).toContain('paired_browser')
  })

  it('checkPreconditions returns missing when hasIntrospection false', () => {
    const contract = buildStepContract(step, { method: 'browser' }, 'execute')
    const missing = checkPreconditions(contract, { pairedBrowser: true, hasIntrospection: false })
    expect(missing).toContain('has_introspection')
  })

  it('checkPreconditions returns empty when all satisfied', () => {
    const contract = buildStepContract(step, { method: 'browser' }, 'execute')
    const missing = checkPreconditions(contract, { pairedBrowser: true, hasIntrospection: true })
    expect(missing).toHaveLength(0)
  })

  it('native resolution has no preconditions', () => {
    const contract = buildStepContract(step, { method: 'native', capability: 'email.send' }, 'execute')
    expect(contract.preconditions).toHaveLength(0)
  })

  it('contract includes requiredProof for browser', () => {
    const contract = buildStepContract(step, { method: 'browser' }, 'execute')
    const types = contract.requiredProof.map((p) => p.type)
    expect(types).toContain('url')
    expect(types).toContain('screenshot')
  })

  it('contract includes failureRecovery string', () => {
    const contract = buildStepContract(step, { method: 'browser' }, 'execute')
    expect(typeof contract.failureRecovery).toBe('string')
    expect(contract.failureRecovery.length).toBeGreaterThan(0)
  })
})
