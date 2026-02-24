/**
 * COUNTERPARTY ENROLLMENT READINESS SCORING
 * 
 * Computes readiness score based on protocol behavior.
 * Threshold: 25
 */

import { createClient } from '@/lib/supabase/server'

export interface CounterpartyReadiness {
  counterpartyFingerprint: string
  readinessScore: number
  isReady: boolean
  breakdown: {
    irreversibleSettlements: number
    mustRelyReceipts: number
    conflictResolutions: number
    derivedStateMatches: number
    counterfactualActions: number
  }
}

/**
 * Compute counterparty readiness score.
 * 
 * Score formula:
 * + irreversible settlements * 3
 * + must_rely receipts * 4
 * + conflict resolutions * 5
 * + derived state matches * 2
 * - counterfactual actions * 6
 */
export async function computeCounterpartyReadiness(params: {
  organizationId: string
  counterpartyFingerprint: string
  threshold?: number
}): Promise<CounterpartyReadiness> {
  const supabase = await createClient()
  const threshold = params.threshold || 25

  // Get all encounters for this counterparty
  const { data: encounters } = await supabase
    .from('counterparty_encounters')
    .select('execution_event_id, irreversible_count, conflict_count')
    .eq('organization_id', params.organizationId)
    .eq('counterparty_fingerprint', params.counterpartyFingerprint)

  if (!encounters || encounters.length === 0) {
    return {
      counterpartyFingerprint: params.counterpartyFingerprint,
      readinessScore: 0,
      isReady: false,
      breakdown: {
        irreversibleSettlements: 0,
        mustRelyReceipts: 0,
        conflictResolutions: 0,
        derivedStateMatches: 0,
        counterfactualActions: 0,
      },
    }
  }

  const executionEventIds = encounters.map((e) => e.execution_event_id)

  // Get execution events with settlements
  const { data: events } = await supabase
    .from('execution_events')
    .select('execution_event_id, finality_level, reliance_level, settlement_id, event_type, canonical')
    .in('execution_event_id', executionEventIds)

  if (!events) {
    return {
      counterpartyFingerprint: params.counterpartyFingerprint,
      readinessScore: 0,
      isReady: false,
      breakdown: {
        irreversibleSettlements: 0,
        mustRelyReceipts: 0,
        conflictResolutions: 0,
        derivedStateMatches: 0,
        counterfactualActions: 0,
      },
    }
  }

  // Count irreversible settlements (only canonical)
  const irreversibleSettlements = events.filter(
    (e: any) =>
      e.finality_level === 'irreversible' && e.settlement_id && e.canonical === true
  ).length

  // Count must_rely receipts (only canonical)
  const mustRelyReceipts = events.filter(
    (e: any) => e.reliance_level === 'must_rely' && e.canonical === true
  ).length

  // Count conflict resolutions (only if resolved, not ongoing)
  const conflictResolutions = encounters.reduce(
    (sum, e) => {
      // Only count if event is finalized (conflict resolved)
      const event = events.find((ev: any) => ev.execution_event_id === e.execution_event_id)
      if (
        event &&
        (event.finality_level === 'firm' || event.finality_level === 'irreversible') &&
        event.canonical === true
      ) {
        return sum + (e.conflict_count || 0)
      }
      return sum
    },
    0
  )

  // Count derived state matches (counterparty has matching derived state)
  const { data: derivedStates } = await supabase
    .from('derived_states')
    .select('id')
    .eq('organization_id', params.organizationId)
    .in('execution_event_id', executionEventIds)
    .eq('canonical', true)

  const derivedStateMatches = derivedStates?.length || 0

  // Count counterfactual actions (actions taken despite must_rely)
  // This would require tracking actual actions, for now assume 0
  const counterfactualActions = 0

  // Compute score
  const score =
    irreversibleSettlements * 3 +
    mustRelyReceipts * 4 +
    conflictResolutions * 5 +
    derivedStateMatches * 2 -
    counterfactualActions * 6

  // Safety checks: Do NOT trigger for degraded guardian mode
  let isGuardianDegraded = false
  try {
    const { data: guardianState } = await supabase
      .from('system_protocol_state')
      .select('mode')
      .limit(1)
      .maybeSingle()

    const guardianMode = (guardianState?.mode as string) || 'normal'
    isGuardianDegraded = guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted'
  } catch {
    // Guardian state table might not exist, assume normal
  }

  // Do NOT trigger if guardian is degraded or score below threshold
  const isReady = !isGuardianDegraded && score >= threshold

  // Upsert readiness record
  await supabase
    .from('counterparty_readiness')
    .upsert(
      {
        organization_id: params.organizationId,
        counterparty_fingerprint: params.counterpartyFingerprint,
        readiness_score: score,
        readiness_threshold: threshold,
        is_ready: isReady,
        last_computed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'organization_id,counterparty_fingerprint',
      }
    )

  return {
    counterpartyFingerprint: params.counterpartyFingerprint,
    readinessScore: score,
    isReady,
    breakdown: {
      irreversibleSettlements,
      mustRelyReceipts,
      conflictResolutions,
      derivedStateMatches,
      counterfactualActions,
    },
  }
}
