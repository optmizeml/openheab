/**
 * No step marked executed without proof: browser steps require url + screenshot/dom; native require receipt/event.
 */

import { describe, it, expect } from 'vitest'
import { buildStepContract } from '@/lib/executeos/step-contracts'
import type { PlanStepCanonical } from '@/lib/executeos/types/canonical'

describe('No executed without proof', () => {
  const browserStep: PlanStepCanonical = {
    id: 's1',
    title: 'Submit form',
    description: 'Submit form',
    kind: 'external_action',
    risk: 'medium',
    requiresApproval: false,
    action: { type: 'OPEN_WORLD', payload: {} },
  }

  it('browser/OPEN_WORLD contract requires url and screenshot proof', () => {
    const contract = buildStepContract(browserStep, { method: 'browser' }, 'execute')
    const proofTypes = contract.requiredProof.map((p) => p.type)
    expect(proofTypes).toContain('url')
    expect(proofTypes).toContain('screenshot')
    expect(contract.requiredProof.length).toBeGreaterThanOrEqual(2)
  })

  it('successCriteria for browser mentions URL and screenshot or DOM', () => {
    const contract = buildStepContract(browserStep, { method: 'browser' }, 'execute')
    expect(contract.successCriteria.toLowerCase()).toMatch(/url|screenshot|dom|proof/)
  })

  it('native contract requires eventId or receipt', () => {
    const contract = buildStepContract(browserStep, { method: 'native', capability: 'email.send' }, 'execute')
    const proofTypes = contract.requiredProof.map((p) => p.type)
    expect(proofTypes.some((t) => t.includes('event') || t.includes('receipt'))).toBe(true)
  })

  it('requiredProof is non-empty for BROWSER and NATIVE', () => {
    const browserContract = buildStepContract(browserStep, { method: 'browser' }, 'execute')
    const nativeContract = buildStepContract(browserStep, { method: 'native', capability: 'x' }, 'execute')
    expect(browserContract.requiredProof.length).toBeGreaterThan(0)
    expect(nativeContract.requiredProof.length).toBeGreaterThan(0)
  })
})
