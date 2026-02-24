/**
 * CPG — Deterministic relation rules. event_type only; no free-form matching.
 */

export const RELATION_RULES: Array<{ cause: string; effect: string; relation_type: string }> = [
  { cause: 'payment_captured', effect: 'invoice_closed', relation_type: 'payment_captured → invoice_closed' },
  { cause: 'invoice_closed', effect: 'order_completed', relation_type: 'invoice_closed → order_completed' },
  { cause: 'order_completed', effect: 'shipment_released', relation_type: 'order_completed → shipment_released' },
  { cause: 'shipment_released', effect: 'access_granted', relation_type: 'shipment_released → access_granted' },
  { cause: 'ticket_resolved', effect: 'subscription_activated', relation_type: 'ticket_resolved → subscription_activated' },
  // v2.1: Billing profile relations
  { cause: 'payment_captured', effect: 'invoice_paid', relation_type: 'payment_captured → invoice_paid' },
  { cause: 'invoice_paid', effect: 'subscription_activated', relation_type: 'invoice_paid → subscription_activated' },
  { cause: 'invoice_failed', effect: 'subscription_canceled', relation_type: 'invoice_failed → subscription_canceled' },
  { cause: 'subscription_activated', effect: 'access_granted', relation_type: 'subscription_activated → access_granted' },
  { cause: 'subscription_canceled', effect: 'access_revoked', relation_type: 'subscription_canceled → access_revoked' },
]

export interface CausalEventLike {
  execution_event_id: string
  event_type: string
  subject_hash?: string
  finalized_at?: string
}

/**
 * Infer relation between cause and effect events if a rule matches.
 * Returns relation_type or null. Deterministic; no heuristics.
 */
export function inferRelation(
  causeEvent: CausalEventLike,
  effectEvent: CausalEventLike
): string | null {
  const causeType = causeEvent.event_type ?? ''
  const effectType = effectEvent.event_type ?? ''
  const rule = RELATION_RULES.find((r) => r.cause === causeType && r.effect === effectType)
  return rule?.relation_type ?? null
}
