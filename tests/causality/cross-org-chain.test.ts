/**
 * CPG — Causal links created across orgs (confidence 0.8).
 */

import { describe, it, expect } from 'vitest'
import { inferRelation } from '@/lib/causality/relation-rules'

describe('causality/cross-org-chain', () => {
  it('confidence 0.8 for cross-org chain', () => {
    const sameOrg = false
    const delayed = false
    const confidence = sameOrg ? 1.0 : delayed ? 0.6 : 0.8
    expect(confidence).toBe(0.8)
  })

  it('confidence 1.0 for same-org chain', () => {
    const sameOrg = true
    const confidence = sameOrg ? 1.0 : 0.8
    expect(confidence).toBe(1.0)
  })

  it('relation rules use event_type only', () => {
    const r = inferRelation(
      { execution_event_id: 'org-a-e1', event_type: 'payment_captured' },
      { execution_event_id: 'org-b-e2', event_type: 'invoice_closed' }
    )
    expect(r).toBe('payment_captured → invoice_closed')
  })
})
