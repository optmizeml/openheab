/**
 * Autonomous Interoperability Layer — Compatibility computation.
 * Derives machine-readable behavior contracts from operational history.
 * Passive, verifiable, optional.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getSystemProtocolMode } from '@/lib/guardian/mode'

export type CompatibilityMode = 'observe' | 'assist' | 'rely' | 'delegate'

export interface CompatibilityContract {
  behavior_mode: CompatibilityMode
  guarantees: {
    finality_consistency: number
    contradiction_rate: number
    temporal_stability: number
  }
  recommended_behavior: {
    allow_preconfirmation: boolean
    suppress_manual_verification: boolean
    accept_reference_outcomes: boolean
    treat_irreversible_as_authoritative: boolean
  }
  validity_window_seconds: number
}

/**
 * Compute compatibility contract for an organization.
 */
export async function computeCompatibilityContract(
  supabase: SupabaseClient,
  organizationId: string
): Promise<CompatibilityContract> {
  const now = new Date()
  const since30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString()

  // Get guardian mode for safety checks
  const { mode: guardianMode } = await getSystemProtocolMode()

  // Get reputation metrics (reuse from reputation layer)
  const { computeOperationalReputation } = await import('@/lib/reputation/compute')
  const reputation = await computeOperationalReputation(supabase, organizationId)

  // Check for recent conflicts
  const { data: recentConflicts } = await supabase
    .from('execution_events')
    .select('id')
    .eq('organization_id', organizationId)
    .gte('created_at', since24h)
    .or('event_type.ilike.%conflict%,state.eq.conflict')

  const hasRecentConflict = (recentConflicts?.length ?? 0) > 0

  // Determine behavior mode
  let behaviorMode: CompatibilityMode = 'observe'

  // Safety constraints: never delegate if unsafe conditions
  const canDelegate =
    guardianMode !== 'degraded' &&
    guardianMode !== 'unsafe' &&
    guardianMode !== 'halted' &&
    !hasRecentConflict &&
    reputation.reliability.temporal_accuracy >= 0.9

  // Delegate: operational_backbone AND dependent_counterparties >= 2
  if (
    canDelegate &&
    reputation.derived_status === 'operational_backbone' &&
    reputation.network.dependent_counterparties >= 2
  ) {
    behaviorMode = 'delegate'
  }
  // Rely: temporal_accuracy > 0.95 AND conflict_rate_30d < 0.02
  else if (
    reputation.reliability.temporal_accuracy > 0.95 &&
    reputation.reliability.conflict_rate_30d < 0.02
  ) {
    behaviorMode = 'rely'
  }
  // Assist: irreversible_rate_30d > 0.9
  else if (reputation.reliability.irreversible_rate_30d > 0.9) {
    behaviorMode = 'assist'
  }
  // Default: observe

  // Recommended behavior based on mode
  const recommendedBehavior = {
    allow_preconfirmation: behaviorMode === 'delegate' || behaviorMode === 'rely',
    suppress_manual_verification: behaviorMode === 'delegate',
    accept_reference_outcomes: behaviorMode !== 'observe',
    treat_irreversible_as_authoritative: behaviorMode === 'delegate' || behaviorMode === 'rely',
  }

  return {
    behavior_mode: behaviorMode,
    guarantees: {
      finality_consistency: reputation.reliability.irreversible_rate_30d,
      contradiction_rate: reputation.reliability.conflict_rate_30d,
      temporal_stability: reputation.reliability.temporal_accuracy,
    },
    recommended_behavior: recommendedBehavior,
    validity_window_seconds: 120,
  }
}

/**
 * Compute compatibility mode for a specific counterparty relationship.
 */
export async function computeCounterpartyCompatibility(
  supabase: SupabaseClient,
  organizationId: string,
  counterpartyFingerprint: string
): Promise<CompatibilityMode> {
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const since14d = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  // Get current state
  const { data: currentState } = await supabase
    .from('counterparty_compatibility_state')
    .select('mode, last_transition_at')
    .eq('org_id', organizationId)
    .eq('counterparty_fingerprint', counterpartyFingerprint)
    .maybeSingle()

  const currentMode = (currentState?.mode ?? 'observe') as CompatibilityMode

  // Check for conflicts (revert immediately)
  const { data: conflicts } = await supabase
    .from('execution_events')
    .select('id')
    .eq('organization_id', organizationId)
    .gte('created_at', since24h)
    .or('event_type.ilike.%conflict%,state.eq.conflict')

  if ((conflicts?.length ?? 0) > 0 && currentMode !== 'observe') {
    // Revert to observe
    await supabase
      .from('counterparty_compatibility_state')
      .upsert(
        {
          org_id: organizationId,
          counterparty_fingerprint: counterpartyFingerprint,
          mode: 'observe',
          last_transition_at: new Date().toISOString(),
          transition_reason: 'conflict_detected',
        },
        { onConflict: 'org_id,counterparty_fingerprint' }
      )
    return 'observe'
  }

  // Get guardian mode
  const { mode: guardianMode } = await getSystemProtocolMode()
  if (guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted') {
    return currentMode === 'delegate' ? 'rely' : currentMode
  }

  // Get network edge metrics
  const { data: edge } = await supabase
    .from('network_edges')
    .select('irreversible_count, conflict_count')
    .eq('org_a_id', organizationId)
    .eq('org_b_fingerprint', counterpartyFingerprint)
    .maybeSingle()

  const irreversibleCount = Number(edge?.irreversible_count) || 0

  // Get temporal accuracy
  const { data: temporal } = await supabase
    .from('network_temporal_accuracy')
    .select('accuracy')
    .eq('org_id', organizationId)
    .eq('counterparty', counterpartyFingerprint)
    .gte('window_start', since14d)
    .order('window_start', { ascending: false })
    .limit(1)
    .maybeSingle()

  const temporalAccuracy = temporal ? Number(temporal.accuracy) : 0

  // Get reputation for backbone check
  const { computeOperationalReputation } = await import('@/lib/reputation/compute')
  const reputation = await computeOperationalReputation(supabase, organizationId)

  // Transition rules
  let newMode: CompatibilityMode = currentMode

  // Safety: never delegate if conditions not met (guardianMode already excluded degraded/unsafe/halted above)
  const canDelegate = temporalAccuracy >= 0.9

  if (currentMode === 'observe' && irreversibleCount >= 10) {
    newMode = 'assist'
  } else if (currentMode === 'assist' && temporalAccuracy > 0.95) {
    // Check if stable for 14 days
    const { data: recentTemporal } = await supabase
      .from('network_temporal_accuracy')
      .select('accuracy, window_start')
      .eq('org_id', organizationId)
      .eq('counterparty', counterpartyFingerprint)
      .gte('window_start', since14d)
      .order('window_start', { ascending: true })

    const allStable =
      recentTemporal &&
      recentTemporal.length > 0 &&
      recentTemporal.every((t: any) => Number(t.accuracy) > 0.95)

    if (allStable) {
      newMode = 'rely'
    }
  } else if (
    currentMode === 'rely' &&
    canDelegate &&
    reputation.derived_status === 'operational_backbone' &&
    reputation.network.dependent_counterparties >= 2
  ) {
    newMode = 'delegate'
  }

  // Update state if changed
  if (newMode !== currentMode) {
    await supabase
      .from('counterparty_compatibility_state')
      .upsert(
        {
          org_id: organizationId,
          counterparty_fingerprint: counterpartyFingerprint,
          mode: newMode,
          last_transition_at: new Date().toISOString(),
          transition_reason: getTransitionReason(currentMode, newMode),
        },
        { onConflict: 'org_id,counterparty_fingerprint' }
      )
  }

  return newMode
}

function getTransitionReason(from: CompatibilityMode, to: CompatibilityMode): string {
  if (from === 'observe' && to === 'assist') return 'irreversible_threshold'
  if (from === 'assist' && to === 'rely') return 'temporal_stability_14d'
  if (from === 'rely' && to === 'delegate') return 'backbone_dependency'
  if (to === 'observe') return 'reverted'
  return 'unknown'
}
