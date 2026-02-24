/**
 * External Trust — Operational history between systems.
 * Computes interaction metrics for verify page display.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export interface OperationalHistory {
  interaction_count: number
  consistency_rate: number
  timing_stability: number
  reliance_level: 'advisory' | 'safe_to_rely' | 'must_rely' | 'none'
}

/**
 * Compute operational history between an organization and a counterparty.
 */
export async function computeOperationalHistory(
  supabase: SupabaseClient,
  organizationId: string,
  counterpartyFingerprint: string
): Promise<OperationalHistory | null> {
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()

  // Get network edge
  const { data: edge } = await supabase
    .from('network_edges')
    .select('irreversible_count, reliance_count, must_rely_count, conflict_count, last_seen_at')
    .eq('org_a_id', organizationId)
    .eq('org_b_fingerprint', counterpartyFingerprint)
    .maybeSingle()

  if (!edge) {
    return null
  }

  const interactionCount = Number(edge.irreversible_count) || 0
  const conflictCount = Number(edge.conflict_count) || 0
  const consistencyRate = interactionCount > 0 ? 1 - conflictCount / interactionCount : 0

  // Timing stability from temporal accuracy
  const { data: temporal } = await supabase
    .from('network_temporal_accuracy')
    .select('accuracy')
    .eq('org_id', organizationId)
    .eq('counterparty', counterpartyFingerprint)
    .gte('window_start', since30d)
    .order('window_start', { ascending: false })
    .limit(1)
    .maybeSingle()

  const timingStability = temporal ? Number(temporal.accuracy) : 0

  // Reliance level
  let relianceLevel: 'advisory' | 'safe_to_rely' | 'must_rely' | 'none' = 'none'
  if (Number(edge.must_rely_count) > 0) {
    relianceLevel = 'must_rely'
  } else if (Number(edge.reliance_count) > 0) {
    relianceLevel = 'safe_to_rely'
  } else if (interactionCount > 0) {
    relianceLevel = 'advisory'
  }

  return {
    interaction_count: interactionCount,
    consistency_rate: Math.round(consistencyRate * 10000) / 10000,
    timing_stability: Math.round(timingStability * 10000) / 10000,
    reliance_level: relianceLevel,
  }
}
