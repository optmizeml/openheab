/**
 * ExecutionOS v2 — Drift Detection. Deterministic drift state computation.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type DriftStatus = 'aligned' | 'lagging' | 'diverged'

export interface SubjectDrift {
  subject_hash: string
  drift_status: DriftStatus
  last_checked_at: string
  missing_expected_events: number
  causal_break_detected: boolean
}

const DRIFT_THRESHOLD_MISSING_EVENTS = 2
const RELIANCE_DROP_THRESHOLD_LEVELS = 2
const RELIANCE_DROP_WINDOW_MS = 24 * 60 * 60 * 1000

/**
 * Compute drift status deterministically.
 * Rules:
 * - If expected downstream causal transition missing beyond threshold → lagging
 * - If conflicting causal branches → diverged
 * - If reliance drops 2 levels within 24h → lagging
 */
export async function computeDriftStatus(
  supabase: SupabaseClient,
  subjectHash: string,
  currentRelianceLevel: string,
  missingExpectedEvents: number,
  hasCausalBreak: boolean
): Promise<DriftStatus> {
  if (hasCausalBreak) return 'diverged'

  if (missingExpectedEvents >= DRIFT_THRESHOLD_MISSING_EVENTS) return 'lagging'

  // Check reliance drop (2 levels within 24h)
  const { data: relianceHistory } = await supabase
    .from('reliance_subjects')
    .select('reliance_level, updated_at')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  if (relianceHistory) {
    const now = Date.now()
    const updatedAt = new Date(relianceHistory.updated_at).getTime()
    if (now - updatedAt < RELIANCE_DROP_WINDOW_MS) {
      const levelOrder: Record<string, number> = {
        verify: 0,
        consistent: 1,
        reliable: 2,
        trusted: 3,
      }
      const currentLevel = levelOrder[currentRelianceLevel] ?? 0
      const previousLevel = levelOrder[relianceHistory.reliance_level] ?? 0
      if (previousLevel - currentLevel >= RELIANCE_DROP_THRESHOLD_LEVELS) {
        return 'lagging'
      }
    }
  }

  return 'aligned'
}

/**
 * Get or compute drift status for subject.
 * v2.1: Includes billing-specific drift rules.
 */
export async function getSubjectDrift(
  supabase: SupabaseClient,
  subjectHash: string,
  currentRelianceLevel: string
): Promise<DriftStatus> {
  const { data: drift } = await supabase
    .from('subject_drift')
    .select('*')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  // Check for causal breaks (invalidated links for this subject)
  const { data: links } = await supabase
    .from('causal_links')
    .select('id')
    .eq('subject_hash', subjectHash)
  const { data: invalidated } = await supabase.from('causal_link_invalidations').select('link_id')
  const invalidSet = new Set((invalidated ?? []).map((r: { link_id: number }) => r.link_id))
  const hasCausalBreak = (links ?? []).some((l: { id: number }) => invalidSet.has(l.id))

  const missingExpectedEvents = drift?.missing_expected_events ?? 0

  // Recompute deterministically
  const status = await computeDriftStatus(
    supabase,
    subjectHash,
    currentRelianceLevel,
    missingExpectedEvents,
    hasCausalBreak
  )

  return status
}
