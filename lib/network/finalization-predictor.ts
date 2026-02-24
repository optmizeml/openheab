/**
 * Phase 27 — Finalization predictor.
 * Deterministic timing from protocol history (no ML). Coordination before events occur.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { listReliability } from './temporal-accuracy'

export interface PredictFinalizationResult {
  predictable: boolean
  expectedSeconds: number
  confidence: number
}

const MIN_SAMPLES_PREDICTABLE = 10
const MIN_TEMPORAL_ACCURACY = 0.9

/**
 * Record one finalization timing: event created at → became irreversible at.
 * Updates rolling average and p95 (approximated via mean + 1.65*std).
 */
export async function recordFinalizationTiming(
  supabase: SupabaseClient,
  params: {
    eventCreatedAt: string
    irreversibleAt: string
    subjectType: string
    orgId: string
    counterpartyFingerprint: string
  }
): Promise<void> {
  const createdMs = new Date(params.eventCreatedAt).getTime()
  const irreversibleMs = new Date(params.irreversibleAt).getTime()
  const seconds = Math.max(0, (irreversibleMs - createdMs) / 1000)

  const { data: row } = await supabase
    .from('network_finalization_patterns')
    .select('samples, sum_seconds, sum_squared_seconds')
    .eq('org_id', params.orgId)
    .eq('counterparty_fingerprint', params.counterpartyFingerprint)
    .eq('subject_type', params.subjectType)
    .single()

  const prev = row as { samples: number; sum_seconds: number; sum_squared_seconds: number } | null
  const n = (prev?.samples ?? 0) + 1
  const sumSec = (prev?.sum_seconds ?? 0) + seconds
  const sumSq = (prev?.sum_squared_seconds ?? 0) + seconds * seconds
  const avg = sumSec / n
  const variance = n > 1 ? (sumSq - (sumSec * sumSec) / n) / (n - 1) : 0
  const std = Math.sqrt(Math.max(0, variance))
  const p95 = avg + 1.65 * std

  await supabase.from('network_finalization_patterns').upsert(
    {
      org_id: params.orgId,
      counterparty_fingerprint: params.counterpartyFingerprint,
      subject_type: params.subjectType,
      avg_seconds_to_irreversible: Math.round(avg * 100) / 100,
      p95_seconds_to_irreversible: Math.round(p95 * 100) / 100,
      samples: n,
      sum_seconds: sumSec,
      sum_squared_seconds: sumSq,
      last_updated: new Date().toISOString(),
    },
    { onConflict: 'org_id,counterparty_fingerprint,subject_type' }
  )
}

/**
 * Predict finalization window for (org, counterparty, subject_type).
 * predictable if samples >= 10 AND temporal_accuracy > 0.9.
 */
export async function predictFinalizationWindow(
  supabase: SupabaseClient,
  orgId: string,
  counterpartyFingerprint: string,
  subjectType: string
): Promise<PredictFinalizationResult> {
  const { data: pattern } = await supabase
    .from('network_finalization_patterns')
    .select('avg_seconds_to_irreversible, p95_seconds_to_irreversible, samples')
    .eq('org_id', orgId)
    .eq('counterparty_fingerprint', counterpartyFingerprint)
    .eq('subject_type', subjectType)
    .single()

  const reliabilityList = await listReliability(supabase, orgId)
  const rel = reliabilityList.find((r) => r.counterparty === counterpartyFingerprint)
  const temporalAccuracy = rel?.accuracy ?? 0

  if (!pattern || (pattern.samples ?? 0) < MIN_SAMPLES_PREDICTABLE || temporalAccuracy <= MIN_TEMPORAL_ACCURACY) {
    return {
      predictable: false,
      expectedSeconds: 0,
      confidence: 0,
    }
  }

  const avg = Number((pattern as any).avg_seconds_to_irreversible ?? 0)
  const p95 = Number((pattern as any).p95_seconds_to_irreversible ?? avg)
  const samples = (pattern as any).samples ?? 0
  const confidence = Math.min(1, temporalAccuracy * (1 - 1 / (samples + 1)))

  return {
    predictable: true,
    expectedSeconds: Math.round(avg),
    confidence,
  }
}

/**
 * Same as predictFinalizationWindow but also returns p95 for expectedSeconds upper bound.
 */
export async function predictFinalizationWindowWithP95(
  supabase: SupabaseClient,
  orgId: string,
  counterpartyFingerprint: string,
  subjectType: string
): Promise<PredictFinalizationResult & { p95Seconds?: number }> {
  const base = await predictFinalizationWindow(supabase, orgId, counterpartyFingerprint, subjectType)
  if (!base.predictable) return base

  const { data: pattern } = await supabase
    .from('network_finalization_patterns')
    .select('p95_seconds_to_irreversible')
    .eq('org_id', orgId)
    .eq('counterparty_fingerprint', counterpartyFingerprint)
    .eq('subject_type', subjectType)
    .single()

  const p95Seconds = pattern ? Math.round(Number((pattern as any).p95_seconds_to_irreversible ?? 0)) : undefined
  return { ...base, p95Seconds }
}
