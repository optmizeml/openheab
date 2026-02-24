/**
 * Autonomous Coordination Layer — Network Learning
 * Records coordination outcomes for conflict prediction improvement.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { getIntentByHash } from './intent-broadcast'

export type CoordinationOutcomeType = 'both_proceeded' | 'one_waited' | 'conflict_occurred' | 'synchronized'

/**
 * Record coordination outcome.
 */
export async function recordCoordinationOutcome(params: {
  intentHashA: string
  intentHashB: string
  outcomeType: CoordinationOutcomeType
  conflictDetected: boolean
}): Promise<void> {
  const supabase = createServiceClient()
  
  // Get organization fingerprints from intents
  const intentA = await getIntentByHash(params.intentHashA)
  const intentB = await getIntentByHash(params.intentHashB)
  
  if (!intentA || !intentB) return
  
  await supabase.from('coordination_outcomes').insert({
    intent_hash_a: params.intentHashA,
    intent_hash_b: params.intentHashB,
    organization_fingerprint_a: intentA.organizationFingerprint,
    organization_fingerprint_b: intentB.organizationFingerprint,
    outcome_type: params.outcomeType,
    conflict_detected: params.conflictDetected,
  })
}

/**
 * Get historical conflict rate between two organizations.
 */
export async function getHistoricalConflictRate(
  orgFingerprintA: string,
  orgFingerprintB: string,
  windowDays: number = 30
): Promise<number> {
  const supabase = createServiceClient()
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString()
  
  const { count: total } = await supabase
    .from('coordination_outcomes')
    .select('*', { count: 'exact', head: true })
    .or(
      `and(organization_fingerprint_a.eq.${orgFingerprintA},organization_fingerprint_b.eq.${orgFingerprintB}),and(organization_fingerprint_a.eq.${orgFingerprintB},organization_fingerprint_b.eq.${orgFingerprintA})`
    )
    .gte('created_at', since)
  
  const { count: conflicts } = await supabase
    .from('coordination_outcomes')
    .select('*', { count: 'exact', head: true })
    .or(
      `and(organization_fingerprint_a.eq.${orgFingerprintA},organization_fingerprint_b.eq.${orgFingerprintB}),and(organization_fingerprint_a.eq.${orgFingerprintB},organization_fingerprint_b.eq.${orgFingerprintA})`
    )
    .eq('conflict_detected', true)
    .gte('created_at', since)
  
  if (!total || total === 0) return 0
  return (conflicts ?? 0) / total
}

/** ICIN: Negotiation outcome for learning (deterministic rules only) */
export type NegotiationResult = 'proceeded' | 'delayed' | 'conflict_detected' | 'confirmed'

export async function recordNegotiationOutcome(params: {
  subjectHash: string
  canonicalIntentHash: string
  result: NegotiationResult
  observedConflict: boolean
}): Promise<void> {
  const supabase = createServiceClient()
  try {
    await supabase.from('icin_negotiation_outcomes').insert({
      subject_hash: params.subjectHash,
      canonical_intent_hash: params.canonicalIntentHash,
      result: params.result,
      observed_conflict: params.observedConflict,
    })
  } catch {}
}
