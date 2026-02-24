/**
 * SAFETY TRIPS — MPNL
 * 
 * Instantly disables mutual passive trust for a counterparty pair.
 * Silent, reversible.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type SafetyTripReason =
  | 'conflict_occurred'
  | 'guardian_degraded'
  | 'counterfactual_execution'
  | 'manual_disable'

/**
 * Disable mutual passive trust for counterparty pair.
 */
export async function disableMutualPassive(
  supabase: SupabaseClient,
  orgAId: string,
  orgBFingerprint: string,
  reason: SafetyTripReason
): Promise<void> {
  await supabase
    .from('counterparty_relationships')
    .update({
      trust_mode: 'none',
      trust_window_until: null,
      updated_at: new Date().toISOString(),
    })
    .eq('org_a_id', orgAId)
    .eq('org_b_fingerprint', orgBFingerprint)
}

/**
 * Check if guardian mode requires disabling all trust windows.
 */
export async function checkGuardianAndDisableIfNeeded(supabase: SupabaseClient): Promise<number> {
  try {
    const { data: guardianState } = await supabase
      .from('system_protocol_state')
      .select('mode')
      .limit(1)
      .maybeSingle()

    const guardianMode = (guardianState?.mode as string) || 'normal'
    const isGuardianDegraded =
      guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted'

    if (!isGuardianDegraded) {
      return 0 // No action needed
    }

    // Disable all active trust windows
    const { data: updated } = await supabase
      .from('counterparty_relationships')
      .update({
        trust_mode: 'none',
        trust_window_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq('trust_mode', 'mutual_passive')
      .not('trust_window_until', 'is', null)
      .select('id')

    return updated?.length || 0
  } catch {
    // Guardian state table might not exist, assume normal
    return 0
  }
}

/**
 * Check for conflicts and disable trust if found.
 */
export async function checkConflictsAndDisableIfNeeded(
  supabase: SupabaseClient,
  orgAId: string,
  orgBFingerprint: string
): Promise<boolean> {
  // Check for recent conflicts involving this pair
  const { data: conflicts } = await supabase
    .from('operational_violations')
    .select('id')
    .eq('organization_id', orgAId)
    .or('violation_reason.ilike.%contradiction%,violation_reason.ilike.%conflict%')
    .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()) // Last 7 days
    .limit(1)
    .maybeSingle()

  if (conflicts) {
    await disableMutualPassive(supabase, orgAId, orgBFingerprint, 'conflict_occurred')
    return true
  }

  return false
}

/**
 * Check for counterfactual execution and disable trust if found.
 */
export async function checkCounterfactualAndDisableIfNeeded(
  supabase: SupabaseClient,
  orgAId: string,
  orgBFingerprint: string
): Promise<boolean> {
  // Check for counterfactual execution violations
  const { data: violations } = await supabase
    .from('operational_violations')
    .select('id')
    .eq('organization_id', orgAId)
    .or('violation_type.eq.counterfactual_execution,violation_reason.ilike.%counterfactual%')
    .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()) // Last 7 days
    .limit(1)
    .maybeSingle()

  if (violations) {
    await disableMutualPassive(supabase, orgAId, orgBFingerprint, 'counterfactual_execution')
    return true
  }

  return false
}
