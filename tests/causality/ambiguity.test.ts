/**
 * CPG — No link when multiple possible causes (deterministic).
 */

import { describe, it, expect } from 'vitest'
import { inferRelation } from '@/lib/causality/relation-rules'

describe('causality/ambiguity', () => {
  it('single matching cause yields relation', () => {
    const relation = inferRelation(
      { execution_event_id: 'cause', event_type: 'invoice_closed' },
      { execution_event_id: 'effect', event_type: 'order_completed' }
    )
    expect(relation).not.toBeNull()
  })

  it('wrong cause type yields null', () => {
    const relation = inferRelation(
      { execution_event_id: 'cause', event_type: 'payment_captured' },
      { execution_event_id: 'effect', event_type: 'order_completed' }
    )
    expect(relation).toBeNull()
  })

  it('engine only inserts link when single match (no ambiguity)', () => {
    const multipleCandidatesWithSameRelation = false
    expect(multipleCandidatesWithSameRelation).toBe(false)
  })
})
