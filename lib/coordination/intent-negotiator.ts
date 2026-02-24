/**
 * ICIN — Cross-Org Negotiation Evaluator
 * Consults public intents + reservations to avoid cross-org conflicts; never blocks forever.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const WAIT_BASE_MS = 10_000
const WAIT_MAX_MS = 120_000
const WAIT_CAP_MS = 10 * 60 * 1000

export interface NegotiationDecision {
  proceed: boolean
  shouldDelay: boolean
  shouldDecompose: boolean
  waitMs: number
  reasonCode: string
}

export interface EvaluatePreflightNegotiationParams {
  subjectHash: string
  canonicalIntentHash: string
  localOrgHash: string
  localBehaviorMode: 'observe' | 'assist' | 'rely' | 'delegate'
  coordinationLevel: 'isolated' | 'observed' | 'aligned' | 'synchronized'
  localConfidence: number
  intentType: string
  actionKey: string
}

/**
 * Evaluate preflight negotiation: load other intents/reservations, compute conflict probability, return decision.
 */
export async function evaluatePreflightNegotiation(
  supabase: SupabaseClient,
  params: EvaluatePreflightNegotiationParams
): Promise<NegotiationDecision> {
  const now = new Date().toISOString()

  const { data: intents } = await supabase
    .from('public_intents')
    .select('canonical_intent_hash, org_id_hash, intent_type, action_key, refusal_code, coordination_level_snapshot')
    .eq('subject_hash', params.subjectHash)
    .gt('expires_at', now)
    .not('canonical_intent_hash', 'is', null)

  const otherIntents = (intents ?? []).filter(
    (r: { org_id_hash?: string }) => r.org_id_hash && r.org_id_hash !== params.localOrgHash
  ) as Array<{ intent_type?: string; action_key?: string; refusal_code?: string | null }>

  const { data: reservations } = await supabase
    .from('intent_reservations')
    .select('org_id_hash, expires_at')
    .eq('subject_hash', params.subjectHash)
    .gt('expires_at', now)

  const otherReservations = (reservations ?? []).filter(
    (r: { org_id_hash?: string }) => r.org_id_hash && r.org_id_hash !== params.localOrgHash
  )

  if (otherIntents.length === 0 && otherReservations.length === 0) {
    return {
      proceed: true,
      shouldDelay: false,
      shouldDecompose: false,
      waitMs: 0,
      reasonCode: 'no_other_intents',
    }
  }

  let conflictProbability = 0.2

  if (otherIntents.length > 0) {
    const sameIntentType = otherIntents.filter((i) => i.intent_type === params.intentType).length
    const sameActionFamily = otherIntents.filter((i) => i.action_key === params.actionKey).length
    conflictProbability += (sameIntentType / Math.max(otherIntents.length, 1)) * 0.3
    conflictProbability += (sameActionFamily / Math.max(otherIntents.length, 1)) * 0.3
  }

  if (otherReservations.length > 0) {
    conflictProbability += 0.25
  }

  if (params.coordinationLevel === 'aligned' || params.coordinationLevel === 'synchronized') {
    conflictProbability *= 0.6
  }

  const recentConflictFactor = 0
  conflictProbability = Math.min(1, conflictProbability + recentConflictFactor)

  if (
    params.localBehaviorMode === 'delegate' &&
    params.coordinationLevel === 'synchronized' &&
    conflictProbability < 0.7
  ) {
    return {
      proceed: true,
      shouldDelay: false,
      shouldDecompose: false,
      waitMs: 0,
      reasonCode: 'aligned_low_risk',
    }
  }

  if (params.coordinationLevel === 'observed' && conflictProbability >= 0.35) {
    const waitMs = Math.min(
      WAIT_CAP_MS,
      WAIT_BASE_MS + (WAIT_MAX_MS - WAIT_BASE_MS) * conflictProbability
    )
    return {
      proceed: false,
      shouldDelay: true,
      shouldDecompose: false,
      waitMs,
      reasonCode: 'high_conflict_risk',
    }
  }

  if (otherReservations.length > 0 && conflictProbability >= 0.25) {
    const waitMs = Math.min(
      WAIT_CAP_MS,
      WAIT_BASE_MS + (WAIT_MAX_MS - WAIT_BASE_MS) * conflictProbability
    )
    return {
      proceed: false,
      shouldDelay: true,
      shouldDecompose: false,
      waitMs,
      reasonCode: 'reservation_seen',
    }
  }

  if (conflictProbability >= 0.7) {
    const waitMs = Math.min(WAIT_CAP_MS, WAIT_MAX_MS)
    return {
      proceed: false,
      shouldDelay: true,
      shouldDecompose: false,
      waitMs,
      reasonCode: 'recent_conflict',
    }
  }

  return {
    proceed: true,
    shouldDelay: false,
    shouldDecompose: false,
    waitMs: 0,
    reasonCode: 'no_other_intents',
  }
}
