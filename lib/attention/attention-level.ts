/**
 * ATTENTION LEVEL COMPUTATION
 * 
 * Progressively reduces user attention as reliability increases.
 * Deterministic computation from compatibility behavior mode, conflict rate,
 * temporal stability, and reference confirmations.
 * 
 * Levels: observe → assist → rely → delegate
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeCompatibilityContract } from '@/lib/compatibility/compute'
import { computeOperationalReputation } from '@/lib/reputation/compute'

export type AttentionLevel = 'observe' | 'assist' | 'rely' | 'delegate'

export interface AttentionMetrics {
  compatibilityMode: 'observe' | 'assist' | 'rely' | 'delegate'
  conflictRate: number // 0-1, conflict_rate_30d
  temporalStability: number // 0-1, temporal_accuracy
  referenceConfirmations: number // Count of confirmed references across counterparties
}

/**
 * Compute attention level for an organization.
 * Deterministic rules based on metrics.
 */
export async function computeAttentionLevel(
  supabase: SupabaseClient,
  organizationId: string
): Promise<AttentionLevel> {
  // Get compatibility contract (includes behavior mode)
  const contract = await computeCompatibilityContract(supabase, organizationId)
  const compatibilityMode = contract.behavior_mode

  // Get reputation metrics
  const reputation = await computeOperationalReputation(supabase, organizationId)
  const conflictRate = reputation.reliability.conflict_rate_30d
  const temporalStability = reputation.reliability.temporal_accuracy

  // Count reference confirmations (settlements across counterparties)
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const { count: referenceConfirmations } = await supabase
    .from('settlement_records')
    .select('id', { count: 'exact', head: true })
    .or(`org_a_id.eq.${organizationId},org_b_id.eq.${organizationId}`)
    .eq('settlement_status', 'settled')
    .gte('settled_at', since30d)

  const metrics: AttentionMetrics = {
    compatibilityMode,
    conflictRate,
    temporalStability,
    referenceConfirmations: referenceConfirmations ?? 0,
  }

  return determineAttentionLevel(metrics)
}

/**
 * Determine attention level from metrics.
 * Rules:
 * - observe: default
 * - assist: consistent successful outcomes (irreversible_rate > 0.9)
 * - rely: low conflict + stable (temporal > 0.95, conflict < 0.02)
 * - delegate: repeated confirmations across counterparties (>= 20 confirmations + operational_backbone)
 */
export function determineAttentionLevel(metrics: AttentionMetrics): AttentionLevel {
  const { compatibilityMode, conflictRate, temporalStability, referenceConfirmations } = metrics

  // Delegate: requires compatibility mode delegate AND sufficient confirmations
  if (compatibilityMode === 'delegate' && referenceConfirmations >= 20) {
    return 'delegate'
  }

  // Rely: compatibility mode rely OR (temporal > 0.95 AND conflict < 0.02)
  if (compatibilityMode === 'rely' || (temporalStability > 0.95 && conflictRate < 0.02)) {
    return 'rely'
  }

  // Assist: compatibility mode assist OR (temporal > 0.9)
  if (compatibilityMode === 'assist' || temporalStability > 0.9) {
    return 'assist'
  }

  // Default: observe
  return 'observe'
}

/**
 * Get attention level with metrics (for diagnostics).
 */
export async function getAttentionLevelWithMetrics(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ level: AttentionLevel; metrics: AttentionMetrics }> {
  const contract = await computeCompatibilityContract(supabase, organizationId)
  const reputation = await computeOperationalReputation(supabase, organizationId)
  
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const { count: referenceConfirmations } = await supabase
    .from('settlement_records')
    .select('id', { count: 'exact', head: true })
    .or(`org_a_id.eq.${organizationId},org_b_id.eq.${organizationId}`)
    .eq('settlement_status', 'settled')
    .gte('settled_at', since30d)

  const metrics: AttentionMetrics = {
    compatibilityMode: contract.behavior_mode,
    conflictRate: reputation.reliability.conflict_rate_30d,
    temporalStability: reputation.reliability.temporal_accuracy,
    referenceConfirmations: referenceConfirmations ?? 0,
  }

  return {
    level: determineAttentionLevel(metrics),
    metrics,
  }
}
