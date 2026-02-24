/**
 * ExecutionOS v2.7 — AHA wiring. Deterministic risk_delta, stability_improved, trust_progress, sequence_status.
 * No PII. No org identity in responses.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const RELIANCE_ORDER: Record<string, number> = { verify: 0, consistent: 1, reliable: 2, trusted: 3 }
const STABILITY_IMPROVEMENT_THRESHOLD = 0.05

export type SequenceStepStatus = 'done' | 'missing' | 'conflict'

export interface SequenceStatus {
  payment: SequenceStepStatus
  subscription: SequenceStepStatus
  access: SequenceStepStatus
}

export interface TrustProgressOut {
  current_level: 'verify' | 'consistent' | 'reliable' | 'trusted'
  previous_level?: 'verify' | 'consistent' | 'reliable' | 'trusted'
  improved?: boolean
}

/**
 * Risk delta: 1 only when subject transitioned from lagging/diverged to aligned (same subject, deterministic).
 * Uses stored subject_drift.drift_status as previous; call before updating subject_drift.
 */
export async function getRiskDelta(
  supabase: SupabaseClient,
  subjectHash: string,
  currentDriftStatus: string
): Promise<number> {
  if (currentDriftStatus !== 'aligned') return 0
  const { data: row } = await supabase
    .from('subject_drift')
    .select('drift_status')
    .eq('subject_hash', subjectHash)
    .maybeSingle()
  const prev = (row as { drift_status?: string } | null)?.drift_status
  if (prev === 'lagging' || prev === 'diverged') return 1
  return 0
}

/**
 * Update subject_drift with current status so next clearing has correct previous for risk_delta.
 */
export async function updateSubjectDriftStatus(
  supabase: SupabaseClient,
  subjectHash: string,
  driftStatus: string
): Promise<void> {
  const now = new Date().toISOString()
  try {
    await supabase
      .from('subject_drift')
      .upsert(
        {
          subject_hash: subjectHash,
          drift_status: driftStatus,
          last_checked_at: now,
          updated_at: now,
        },
        { onConflict: 'subject_hash' }
      )
  } catch {
    // ignore
  }
}

/**
 * Stability improved: true only when current score >= prior + 0.05. Updates snapshot.
 */
export async function getStabilityImproved(
  supabase: SupabaseClient,
  subjectHash: string,
  currentScore: number
): Promise<boolean> {
  const { data: row } = await supabase
    .from('subject_stability_snapshot')
    .select('stability_score')
    .eq('subject_hash', subjectHash)
    .maybeSingle()
  const prior = (row as { stability_score?: number } | null)?.stability_score ?? 0
  const improved = currentScore >= prior + STABILITY_IMPROVEMENT_THRESHOLD
  const now = new Date().toISOString()
  try {
    await supabase
      .from('subject_stability_snapshot')
      .upsert(
        { subject_hash: subjectHash, stability_score: currentScore, updated_at: now },
        { onConflict: 'subject_hash' }
      )
  } catch {
    // ignore
  }
  return improved
}

/**
 * Trust progress: current_level, previous_level, improved (only on upgrade). Updates snapshot.
 */
export async function getTrustProgress(
  supabase: SupabaseClient,
  subjectHash: string,
  currentLevel: string
): Promise<TrustProgressOut> {
  const level = (['verify', 'consistent', 'reliable', 'trusted'].includes(currentLevel)
    ? currentLevel
    : 'verify') as TrustProgressOut['current_level']
  const { data: row } = await supabase
    .from('subject_reliance_snapshot')
    .select('last_reliance_level')
    .eq('subject_hash', subjectHash)
    .maybeSingle()
  const prevLevel = (row as { last_reliance_level?: string } | null)?.last_reliance_level as TrustProgressOut['previous_level'] | undefined
  const currentIdx = RELIANCE_ORDER[level] ?? 0
  const prevIdx = prevLevel != null ? (RELIANCE_ORDER[prevLevel] ?? 0) : -1
  const improved = prevLevel != null && currentIdx > prevIdx
  const now = new Date().toISOString()
  try {
    await supabase
      .from('subject_reliance_snapshot')
      .upsert(
        { subject_hash: subjectHash, last_reliance_level: level, updated_at: now },
        { onConflict: 'subject_hash' }
      )
  } catch {
    // ignore
  }
  return {
    current_level: level,
    ...(prevLevel != null && { previous_level: prevLevel }),
    ...(improved && { improved: true }),
  }
}

/**
 * Sequence status for billing 3-step strip. Omit for non-billing (UI handles absence).
 */
export function getSequenceStatus(billingStatus: string | null | undefined): SequenceStatus | null {
  if (billingStatus == null || billingStatus === '') return null
  const s = String(billingStatus).toLowerCase()
  const payment: SequenceStepStatus =
    s.includes('paid') || s.includes('payment') || s.includes('active') ? 'done' : 'missing'
  const subscription: SequenceStepStatus =
    s.includes('subscription') || s.includes('active') || s.includes('granted')
      ? 'done'
      : s.includes('cancel')
        ? 'conflict'
        : 'missing'
  const access: SequenceStepStatus =
    s.includes('granted') || s.includes('access') ? 'done' : s.includes('revoked') ? 'conflict' : 'missing'
  return { payment, subscription, access }
}
