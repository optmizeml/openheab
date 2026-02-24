/**
 * Protocol Gravity Layer — Coordination computation.
 * Derives coordination state from operational history.
 * Passive, verifiable, optional.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { computeCounterpartyCompatibility } from '@/lib/compatibility/compute'
import { computeOperationalReputation } from '@/lib/reputation/compute'

export type CoordinationLevel = 'none' | 'observing' | 'mirroring' | 'synchronized'

export interface MirrorSafety {
  mirror_safe: boolean
  mirror_confidence: number
}

/**
 * Compute mirror safety for a counterparty relationship.
 */
export async function computeMirrorSafety(
  supabase: SupabaseClient,
  organizationId: string,
  counterpartyFingerprint: string
): Promise<MirrorSafety> {
  const { mode: guardianMode } = await getSystemProtocolMode()
  
  // Safety: never mirror if guardian degraded
  if (guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted') {
    return { mirror_safe: false, mirror_confidence: 0 }
  }

  // Check for recent conflicts
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { data: conflicts } = await supabase
    .from('execution_events')
    .select('id')
    .eq('organization_id', organizationId)
    .gte('created_at', since24h)
    .or('event_type.ilike.%conflict%,state.eq.conflict')

  if ((conflicts?.length ?? 0) > 0) {
    return { mirror_safe: false, mirror_confidence: 0 }
  }

  // Get compatibility mode
  const behaviorMode = await computeCounterpartyCompatibility(supabase, organizationId, counterpartyFingerprint)

  // Get reputation metrics
  const reputation = await computeOperationalReputation(supabase, organizationId)

  // Mirror safety rules
  const mirrorSafe =
    (behaviorMode === 'rely' || behaviorMode === 'delegate') &&
    ((reputation.reliability as { contradiction_rate?: number }).contradiction_rate ?? reputation.reliability.conflict_rate_30d) < 0.02 &&
    reputation.reliability.temporal_accuracy > 0.95

  // Confidence based on metrics
  const confidence = mirrorSafe
    ? Math.min(
        1.0,
        reputation.reliability.temporal_accuracy * 0.5 +
          (1 - ((reputation.reliability as { contradiction_rate?: number }).contradiction_rate ?? reputation.reliability.conflict_rate_30d)) * 0.3 +
          (behaviorMode === 'delegate' ? 0.2 : behaviorMode === 'rely' ? 0.1 : 0)
      )
    : 0

  return {
    mirror_safe: mirrorSafe,
    mirror_confidence: Math.round(confidence * 10000) / 10000,
  }
}

/**
 * Compute coordination level for a counterparty relationship.
 */
export async function computeCoordinationLevel(
  supabase: SupabaseClient,
  organizationId: string,
  counterpartyFingerprint: string
): Promise<CoordinationLevel> {
  const since14d = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  // Get current state
  const { data: currentState } = await supabase
    .from('counterparty_coordination_state')
    .select('coordination_level, last_updated')
    .eq('org_id', organizationId)
    .eq('counterparty_fingerprint', counterpartyFingerprint)
    .maybeSingle()

  const currentLevel = (currentState?.coordination_level ?? 'none') as CoordinationLevel

  // Check for conflicts (revert to observing)
  const { data: conflicts } = await supabase
    .from('execution_events')
    .select('id')
    .eq('organization_id', organizationId)
    .gte('created_at', since24h)
    .or('event_type.ilike.%conflict%,state.eq.conflict')

  if ((conflicts?.length ?? 0) > 0 && currentLevel !== 'none' && currentLevel !== 'observing') {
    await supabase
      .from('counterparty_coordination_state')
      .upsert(
        {
          org_id: organizationId,
          counterparty_fingerprint: counterpartyFingerprint,
          coordination_level: 'observing',
          last_updated: new Date().toISOString(),
          transition_reason: 'conflict_detected',
        },
        { onConflict: 'org_id,counterparty_fingerprint' }
      )
    return 'observing'
  }

  // Safety checks: never allow mirroring or synchronized if guardian degraded
  const { mode: guardianMode } = await getSystemProtocolMode()
  if (guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted') {
    if (currentLevel === 'synchronized' || currentLevel === 'mirroring') {
      await supabase
        .from('counterparty_coordination_state')
        .upsert(
          {
            org_id: organizationId,
            counterparty_fingerprint: counterpartyFingerprint,
            coordination_level: 'observing',
            last_updated: new Date().toISOString(),
            transition_reason: 'guardian_' + guardianMode,
          },
          { onConflict: 'org_id,counterparty_fingerprint' }
        )
      return 'observing'
    }
    return currentLevel
  }

  // Count irreversible interactions
  const { data: networkEdge } = await supabase
    .from('network_edges')
    .select('irreversible_count')
    .eq('org_a_id', organizationId)
    .eq('org_b_fingerprint', counterpartyFingerprint)
    .maybeSingle()

  const irreversibleCount = Number(networkEdge?.irreversible_count) || 0

  // Get mirror safety
  const mirrorSafety = await computeMirrorSafety(supabase, organizationId, counterpartyFingerprint)

  // Get behavior mode
  const behaviorMode = await computeCounterpartyCompatibility(supabase, organizationId, counterpartyFingerprint)

  // Check shared reference state (both orgs have ≥10 irreversible in 14d)
  const { data: sharedEvents } = await supabase
    .from('execution_events')
    .select('organization_id')
    .in('finality_level', ['firm', 'irreversible'])
    .gte('created_at', since14d)
    .limit(1000)

  const orgIds = new Set((sharedEvents ?? []).map((e: any) => e.organization_id))
  const sharedReferenceState = orgIds.size >= 2

  // Transition rules
  let newLevel: CoordinationLevel = currentLevel

  // none → observing: ≥5 interactions
  if (currentLevel === 'none' && irreversibleCount >= 5) {
    newLevel = 'observing'
  }
  // observing → mirroring: mirror_safe true for 7 days
  else if (currentLevel === 'observing' && mirrorSafety.mirror_safe) {
    // If we've been in observing for 7+ days and mirror_safe is true, transition
    if (currentState) {
      const daysInObserving = (Date.now() - new Date(currentState.last_updated).getTime()) / (24 * 60 * 60 * 1000)
      if (daysInObserving >= 7) {
        newLevel = 'mirroring'
      }
    }
  }
  // mirroring → synchronized: delegate mode + shared reference state
  else if (
    currentLevel === 'mirroring' &&
    behaviorMode === 'delegate' &&
    sharedReferenceState
  ) {
    newLevel = 'synchronized'
  }

  // Update state if changed
  if (newLevel !== currentLevel) {
    await supabase
      .from('counterparty_coordination_state')
      .upsert(
        {
          org_id: organizationId,
          counterparty_fingerprint: counterpartyFingerprint,
          coordination_level: newLevel,
          last_updated: new Date().toISOString(),
          transition_reason: getCoordinationTransitionReason(currentLevel, newLevel),
        },
        { onConflict: 'org_id,counterparty_fingerprint' }
      )
  }

  return newLevel
}

function getCoordinationTransitionReason(from: CoordinationLevel, to: CoordinationLevel): string {
  if (from === 'none' && to === 'observing') return 'interaction_threshold'
  if (from === 'observing' && to === 'mirroring') return 'mirror_safe_7d'
  if (from === 'mirroring' && to === 'synchronized') return 'delegate_shared'
  if (to === 'observing' && from !== 'none') return 'reverted'
  return 'unknown'
}

/**
 * Check if reference state is shared (both orgs have interacted).
 */
export async function isSharedReferenceState(
  supabase: SupabaseClient,
  organizationId: string,
  counterpartyFingerprint: string
): Promise<boolean> {
  const since14d = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()

  // Count irreversible events for this org
  const { data: orgEvents } = await supabase
    .from('execution_events')
    .select('id')
    .eq('organization_id', organizationId)
    .in('finality_level', ['firm', 'irreversible'])
    .gte('created_at', since14d)

  const orgCount = orgEvents?.length ?? 0

  // Check if counterparty has events (via network edges or encounters)
  const { data: edge } = await supabase
    .from('network_edges')
    .select('irreversible_count')
    .eq('org_a_id', organizationId)
    .eq('org_b_fingerprint', counterpartyFingerprint)
    .maybeSingle()

  const counterpartyCount = Number(edge?.irreversible_count) || 0

  return orgCount >= 10 && counterpartyCount >= 10
}
