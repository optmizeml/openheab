/**
 * Receipts: always show what happened, proof, how to verify, next recommended action.
 * @vitest-environment jsdom
 */

import { describe, it, expect } from 'vitest'
import { buildReceiptAndRecovery } from '@/lib/executeos/receipt-recovery'

describe('Receipt-proof consistency', () => {
  it('buildReceiptAndRecovery returns receiptSummary', () => {
    const r = buildReceiptAndRecovery(
      { runId: 'r1', goalId: 'g1', terminal: 'COMPLETE_WITH_PROOF', proofAnchorCount: 2 },
      undefined,
      undefined
    )
    expect(r.receiptSummary).toBeDefined()
    expect(typeof r.receiptSummary).toBe('string')
    expect(r.receiptSummary.length).toBeGreaterThan(0)
  })

  it('buildReceiptAndRecovery returns proofAnchors from contract when provided', () => {
    const contract = {
      id: 'c1',
      title: 'Step',
      type: 'BROWSER' as const,
      preconditions: [],
      requiredProof: [
        { type: 'url', description: 'Final URL' },
        { type: 'screenshot', description: 'Screenshot' },
      ],
      successCriteria: 'Done',
      failureRecovery: 'Retry or continue manually.',
    }
    const r = buildReceiptAndRecovery({ runId: 'r1', goalId: 'g1' }, undefined, contract)
    expect(r.proofAnchors).toHaveLength(2)
    expect(r.proofAnchors.map((p) => p.type)).toContain('url')
    expect(r.proofAnchors.map((p) => p.type)).toContain('screenshot')
  })

  it('buildReceiptAndRecovery returns recoverySteps (non-empty)', () => {
    const r = buildReceiptAndRecovery({}, undefined, undefined)
    expect(Array.isArray(r.recoverySteps)).toBe(true)
    expect(r.recoverySteps.length).toBeGreaterThan(0)
  })

  it('buildReceiptAndRecovery returns suggestedNextAction with label and action', () => {
    const r = buildReceiptAndRecovery({}, undefined, undefined)
    expect(r.suggestedNextAction).toBeDefined()
    expect(typeof r.suggestedNextAction.label).toBe('string')
    expect(['retry', 'continue', 'export_trace', 'share']).toContain(r.suggestedNextAction.action)
  })
})
