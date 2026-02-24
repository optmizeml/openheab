/**
 * OLT — Safeguards. Reliance MUST reset to "verify" when conditions not met.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { RelianceLevel } from './reliability-score'
import { computeReliabilityScore } from './reliability-score'

const CONFLICT_RESET_WINDOW_MS = 24 * 60 * 60 * 1000

export interface RelianceRow {
  confirmations: number
  conflicts: number
  last_conflict_at: string | null
  reliance_level: RelianceLevel
  reliability_score: number
}

/**
 * Effective reliance level after safeguards. Resets to verify when:
 * - new conflict within last 24h
 * - causal chain invalidated for this subject
 * - guardian unsafe
 */
export async function getEffectiveRelianceLevel(
  supabase: SupabaseClient,
  subjectHash: string,
  row: RelianceRow
): Promise<{ reliance_level: RelianceLevel; reliability_score: number }> {
  const now = Date.now()

  if (row.last_conflict_at) {
    const conflictAt = new Date(row.last_conflict_at).getTime()
    if (now - conflictAt < CONFLICT_RESET_WINDOW_MS) {
      return {
        reliance_level: 'verify',
        reliability_score: computeReliabilityScore(row.confirmations, row.conflicts),
      }
    }
  }

  const { data: invalidLinks } = await supabase
    .from('causal_link_invalidations')
    .select('link_id')
  const invalidSet = new Set((invalidLinks ?? []).map((r: { link_id: number }) => r.link_id))
  const { data: links } = await supabase
    .from('causal_links')
    .select('id')
    .eq('subject_hash', subjectHash)
  const subjectHasInvalidatedLink = (links ?? []).some((r: { id: number }) => invalidSet.has(r.id))
  if (subjectHasInvalidatedLink) {
    return {
      reliance_level: 'verify',
      reliability_score: row.reliability_score,
    }
  }

  try {
    const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
    const { mode } = await getSystemProtocolMode()
    if (mode === 'unsafe' || mode === 'halted') {
      return {
        reliance_level: 'verify',
        reliability_score: row.reliability_score,
      }
    }
  } catch {
    // assume normal
  }

  return {
    reliance_level: row.reliance_level,
    reliability_score: row.reliability_score,
  }
}
