/**
 * CPG — payment → invoice → shipment chain created (deterministic relation rules).
 */

import { describe, it, expect } from 'vitest'
import { inferRelation, RELATION_RULES } from '@/lib/causality/relation-rules'

describe('causality/chain-inference', () => {
  it('payment_captured → invoice_closed', () => {
    const relation = inferRelation(
      { execution_event_id: 'e1', event_type: 'payment_captured' },
      { execution_event_id: 'e2', event_type: 'invoice_closed' }
    )
    expect(relation).toBe('payment_captured → invoice_closed')
  })

  it('invoice_closed → order_completed', () => {
    const relation = inferRelation(
      { execution_event_id: 'a', event_type: 'invoice_closed' },
      { execution_event_id: 'b', event_type: 'order_completed' }
    )
    expect(relation).toBe('invoice_closed → order_completed')
  })

  it('order_completed → shipment_released', () => {
    const relation = inferRelation(
      { execution_event_id: 'a', event_type: 'order_completed' },
      { execution_event_id: 'b', event_type: 'shipment_released' }
    )
    expect(relation).toBe('order_completed → shipment_released')
  })

  it('full chain: payment → invoice → order → shipment → access', () => {
    const steps = [
      ['payment_captured', 'invoice_closed'],
      ['invoice_closed', 'order_completed'],
      ['order_completed', 'shipment_released'],
      ['shipment_released', 'access_granted'],
    ]
    for (const [cause, effect] of steps) {
      expect(inferRelation(
        { execution_event_id: 'x', event_type: cause },
        { execution_event_id: 'y', event_type: effect }
      )).toBeTruthy()
    }
  })

  it('no free-form matching: unknown types return null', () => {
    expect(inferRelation(
      { execution_event_id: 'e1', event_type: 'custom_event' },
      { execution_event_id: 'e2', event_type: 'other_event' }
    )).toBeNull()
  })
})
