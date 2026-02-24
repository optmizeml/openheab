/**
 * Decision Engine — Machine Decision Affordances
 * 
 * Computes single decision answer for external systems based on behavior mode,
 * mirror safety, consistency, and conflict detection.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type Decision = 'accept' | 'accept_with_monitoring' | 'verify_manually' | 'reject'
export type Authority = 'none' | 'advisory' | 'strong' | 'authoritative'

export interface DecisionProfile {
  decision: Decision
  authority: Authority
  reason_codes: string[]
  safe_until: string | null
  recommended_ttl_seconds: number
  confidence: number
}

/**
 * Compute decision profile for an execution event.
 */
export async function computeDecisionProfile(
  supabase: SupabaseClient,
  organizationId: string,
  counterpartyFingerprint: string | null,
  event: {
    finality_level: string
    canonical: boolean
    mirror_safe?: boolean
    mirror_confidence?: number
  },
  behaviorMode: string,
  consistency: number,
  hasConflict: boolean
): Promise<DecisionProfile> {
  const reasonCodes: string[] = []
  let decision: Decision = 'verify_manually'
  let authority: Authority = 'advisory'
  let confidence = 0.5
  let safeUntil: string | null = null
  let recommendedTtl = 60 // Default: 1 minute

  // Rule: conflict or low accuracy → reject (highest priority)
  if (hasConflict || consistency < 0.8) {
    decision = 'reject'
    authority = 'none'
    confidence = 0.3
    recommendedTtl = 0 // Don't cache
    if (hasConflict) reasonCodes.push('conflict_detected')
    if (consistency < 0.8) reasonCodes.push('low_consistency')
  }
  // Rule: delegate + mirror_safe → accept
  else if (behaviorMode === 'delegate' && event.mirror_safe === true) {
    decision = 'accept'
    authority = 'authoritative'
    confidence = Math.min(0.98, (event.mirror_confidence || 0.95))
    recommendedTtl = 86400 // 24 hours
    reasonCodes.push('delegate_mode', 'mirror_safe')
    
    // Set safe_until based on finality
    if (event.finality_level === 'irreversible') {
      safeUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString() // 1 year
    } else if (event.finality_level === 'firm') {
      safeUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() // 7 days
    }
  }
  // Rule: rely + high consistency → accept_with_monitoring
  else if (behaviorMode === 'rely' && consistency >= 0.95) {
    decision = 'accept_with_monitoring'
    authority = 'strong'
    confidence = Math.min(0.95, consistency)
    recommendedTtl = 3600 // 1 hour
    reasonCodes.push('rely_mode', 'high_consistency')
    
    if (event.finality_level === 'irreversible') {
      safeUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30 days
    }
  }
  // Rule: assist → verify_manually
  else if (behaviorMode === 'assist') {
    decision = 'verify_manually'
    authority = 'advisory'
    confidence = 0.7
    recommendedTtl = 300 // 5 minutes
    reasonCodes.push('assist_mode')
  }
  // Rule: observe → verify_manually
  else if (behaviorMode === 'observe') {
    decision = 'verify_manually'
    authority = 'advisory'
    confidence = 0.6
    recommendedTtl = 300 // 5 minutes
    reasonCodes.push('observe_mode')
  }
  // Default: verify_manually
  else {
    decision = 'verify_manually'
    authority = 'advisory'
    confidence = 0.6
    recommendedTtl = 300
    reasonCodes.push('default_verification')
  }

  // Adjust confidence based on canonical status
  if (event.canonical) {
    confidence = Math.min(0.99, confidence + 0.1)
    reasonCodes.push('canonical')
  }

  // Adjust confidence based on finality
  if (event.finality_level === 'irreversible') {
    confidence = Math.min(0.99, confidence + 0.05)
    reasonCodes.push('irreversible')
  } else if (event.finality_level === 'firm') {
    confidence = Math.min(0.95, confidence + 0.03)
    reasonCodes.push('firm')
  }

  return {
    decision,
    authority,
    reason_codes: reasonCodes,
    safe_until: safeUntil,
    recommended_ttl_seconds: recommendedTtl,
    confidence: Math.round(confidence * 10000) / 10000, // Round to 4 decimal places
  }
}

/**
 * Compute dependency level from interaction history.
 */
export async function computeDependencyLevel(
  supabase: SupabaseClient,
  organizationId: string,
  counterpartyFingerprint: string | null
): Promise<'none' | 'emerging' | 'established' | 'critical'> {
  if (!counterpartyFingerprint) {
    return 'none'
  }

  // Count fulfilled intents
  const { count: fulfilledIntents } = await supabase
    .from('operational_intents')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('counterparty_fingerprint', counterpartyFingerprint)
    .eq('status', 'fulfilled')

  const fulfilledCount = fulfilledIntents || 0

  // Check network edge for interaction frequency
  const { data: edge } = await supabase
    .from('network_edges')
    .select('irreversible_count, reliance_count, must_rely_count')
    .eq('org_a_id', organizationId)
    .eq('org_b_fingerprint', counterpartyFingerprint)
    .maybeSingle()

  const irreversibleCount = edge ? (Number(edge.irreversible_count) || 0) : 0
  const mustRelyCount = edge ? (Number(edge.must_rely_count) || 0) : 0

  // Critical: ≥20 fulfilled intents AND must_rely_count > 0
  if (fulfilledCount >= 20 && mustRelyCount > 0) {
    return 'critical'
  }

  // Established: ≥20 fulfilled intents OR ≥50 irreversible interactions
  if (fulfilledCount >= 20 || irreversibleCount >= 50) {
    return 'established'
  }

  // Emerging: ≥5 fulfilled intents OR ≥10 irreversible interactions
  if (fulfilledCount >= 5 || irreversibleCount >= 10) {
    return 'emerging'
  }

  return 'none'
}
