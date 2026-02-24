/**
 * OLT — Reliance update engine. Never decrease confirmations; conflicts reduce score only.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  computeReliabilityScore,
  computeRelianceLevel,
  type RelianceLevel,
} from './reliability-score'
import { getEffectiveRelianceLevel } from './safeguards'

export interface RelianceSubjectRow {
  subject_hash: string
  confirmations: number
  conflicts: number
  last_confirmation_at: string | null
  last_conflict_at: string | null
  reliability_score: number
  reliance_level: RelianceLevel
}

/**
 * Record a confirmation for subject_hash (canonical finalized event observed).
 * Never decrease confirmations.
 */
export async function recordConfirmation(
  supabase: SupabaseClient,
  subjectHash: string
): Promise<void> {
  const now = new Date().toISOString()
  const { data: row } = await supabase
    .from('reliance_subjects')
    .select('confirmations, conflicts, last_conflict_at')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  const confirmations = (row?.confirmations ?? 0) + 1
  const conflicts = row?.conflicts ?? 0
  const score = computeReliabilityScore(confirmations, conflicts)
  const level = computeRelianceLevel(confirmations, conflicts)

  const payload: Record<string, unknown> = {
    subject_hash: subjectHash,
    confirmations,
    conflicts,
    last_confirmation_at: now,
    reliability_score: score,
    reliance_level: level,
    updated_at: now,
  }
  if (row?.last_conflict_at != null) payload.last_conflict_at = row.last_conflict_at

  await supabase.from('reliance_subjects').upsert(payload, { onConflict: 'subject_hash' })
}

/**
 * Record a conflict for subject_hash. Never delete history; conflicts reduce score.
 */
export async function recordConflict(
  supabase: SupabaseClient,
  subjectHash: string
): Promise<void> {
  const now = new Date().toISOString()
  const { data: row } = await supabase
    .from('reliance_subjects')
    .select('confirmations, conflicts, last_confirmation_at')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  const confirmations = row?.confirmations ?? 0
  const conflicts = (row?.conflicts ?? 0) + 1
  const score = computeReliabilityScore(confirmations, conflicts)
  const level = computeRelianceLevel(confirmations, conflicts)

  const payload: Record<string, unknown> = {
    subject_hash: subjectHash,
    confirmations,
    conflicts,
    last_conflict_at: now,
    reliability_score: score,
    reliance_level: level,
    updated_at: now,
  }
  if (row?.last_confirmation_at != null) payload.last_confirmation_at = row.last_confirmation_at

  await supabase.from('reliance_subjects').upsert(payload, { onConflict: 'subject_hash' })
}

/**
 * Get reliance state for a subject, with safeguards applied (e.g. reset to verify if recent conflict).
 */
export async function getRelianceForSubject(
  supabase: SupabaseClient,
  subjectHash: string
): Promise<{
  reliance_level: RelianceLevel
  reliability_score: number
  confirmations: number
  conflicts: number
  conflict_recent: boolean
  economic_weight: number | null
  reliance_guidance: string
} | null> {
  const { data: row } = await supabase
    .from('reliance_subjects')
    .select('*')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  const CONFLICT_RECENT_MS = 24 * 60 * 60 * 1000

  if (!row) {
    return {
      reliance_level: 'verify',
      reliability_score: 0,
      confirmations: 0,
      conflicts: 0,
      conflict_recent: false,
      economic_weight: null,
      reliance_guidance: 'Independent confirmation recommended.',
    }
  }

  const effective = await getEffectiveRelianceLevel(supabase, subjectHash, {
    confirmations: row.confirmations,
    conflicts: row.conflicts,
    last_conflict_at: row.last_conflict_at,
    reliance_level: row.reliance_level as RelianceLevel,
    reliability_score: row.reliability_score,
  })

  const conflict_recent =
    !!row.last_conflict_at &&
    Date.now() - new Date(row.last_conflict_at).getTime() < CONFLICT_RECENT_MS

  // Get economic weight from profile
  const { getSubjectProfile } = await import('@/lib/clearing/subject-profiles')
  const profile = await getSubjectProfile(supabase, subjectHash)
  const economic_weight = profile?.economic_weight ?? null

  // Use weighted score if economic_weight available
  let finalScore = effective.reliability_score
  if (economic_weight !== null && row.confirmations > 0) {
    const { computeWeightedReliabilityScore } = await import('@/lib/clearing/economic-weight')
    const weighted = await computeWeightedReliabilityScore(
      supabase,
      subjectHash,
      row.confirmations,
      row.conflicts
    )
    finalScore = weighted.score
  }

  const { RELIANCE_GUIDANCE } = await import('./reliability-score')
  return {
    reliance_level: effective.reliance_level,
    reliability_score: finalScore,
    confirmations: row.confirmations,
    conflicts: row.conflicts,
    conflict_recent,
    economic_weight,
    reliance_guidance: RELIANCE_GUIDANCE[effective.reliance_level],
  }
}
