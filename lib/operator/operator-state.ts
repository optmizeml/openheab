/**
 * ExecutionOS v3.1 — Operator state computation. From drift, reliance, coordination, active, recent execution.
 * No PII.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getSubjectDrift } from '@/lib/clearing/drift-detection'
import { getRelianceForSubject } from '@/lib/reliance/engine'
import { getStabilitySignals } from '@/lib/observability/stability-score'

export type OperatorIntentState =
  | 'initializing'
  | 'maintaining'
  | 'repairing'
  | 'awaiting_approval'
  | 'awaiting_reauth'
  | 'fulfilled'
  | 'paused'

export interface OperatorIntentStatus {
  intent_id: string
  subject_type: string
  state: OperatorIntentState
  stability_score: number
  last_action: string | null
  interruptions_count: number
  life_area_name?: string
}

/**
 * Compute state for one intent. Deterministic from drift, reliance, active.
 */
export async function computeIntentState(
  supabase: SupabaseClient,
  intent: {
    id: string
    organization_id: string
    subject_hash: string
    subject_type: string
    active: boolean
    authority_granted: boolean
  },
  options: {
    lastFeedSummary?: string | null
    interruptionsCount?: number
    lifeAreaName?: string | null
  } = {}
): Promise<OperatorIntentStatus> {
  const { lastFeedSummary = null, interruptionsCount = 0, lifeAreaName = null } = options
  const life_area_name = lifeAreaName ?? undefined

  if (!intent.active) {
    return {
      intent_id: intent.id,
      subject_type: intent.subject_type,
      state: 'fulfilled',
      stability_score: 0,
      last_action: lastFeedSummary,
      interruptions_count: interruptionsCount,
      life_area_name,
    }
  }

  if (!intent.authority_granted) {
    return {
      intent_id: intent.id,
      subject_type: intent.subject_type,
      state: 'paused',
      stability_score: 0,
      last_action: lastFeedSummary,
      interruptions_count: interruptionsCount,
      life_area_name,
    }
  }

  const reliance = await getRelianceForSubject(supabase, intent.subject_hash)
  const driftStatus = await getSubjectDrift(supabase, intent.subject_hash, reliance?.reliance_level ?? 'verify')
  const signals = getStabilitySignals(
    reliance?.reliance_level ?? 'verify',
    0,
    driftStatus,
    'proceed',
    0
  )
  const stability_score = Math.round(signals.stability_score * 100) / 100

  if (driftStatus === 'diverged') {
    return {
      intent_id: intent.id,
      subject_type: intent.subject_type,
      state: 'repairing',
      stability_score,
      last_action: lastFeedSummary,
      interruptions_count: interruptionsCount,
      life_area_name,
    }
  }

  if (driftStatus === 'lagging') {
    return {
      intent_id: intent.id,
      subject_type: intent.subject_type,
      state: 'awaiting_reauth',
      stability_score,
      last_action: lastFeedSummary,
      interruptions_count: interruptionsCount,
      life_area_name,
    }
  }

  return {
    intent_id: intent.id,
    subject_type: intent.subject_type,
    state: 'maintaining',
    stability_score,
    last_action: lastFeedSummary,
    interruptions_count: interruptionsCount,
    life_area_name,
  }
}
