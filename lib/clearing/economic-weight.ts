/**
 * ExecutionOS v2 — Economic Weighting. Weight confirmations by economic importance.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getSubjectProfile } from './subject-profiles'

/**
 * Compute weighted reliability score.
 * weighted_score = (sum(confirmations * economic_weight)) / (sum(confirmations * economic_weight) + conflicts + 1)
 * Falls back to normal score if weight null.
 */
export async function computeWeightedReliabilityScore(
  supabase: SupabaseClient,
  subjectHash: string,
  confirmations: number,
  conflicts: number
): Promise<{ score: number; economic_weight: number | null }> {
  const profile = await getSubjectProfile(supabase, subjectHash)

  if (!profile || profile.economic_weight === null) {
    // Fallback to normal score
    const normalScore = confirmations / (confirmations + conflicts + 1)
    return { score: Math.min(1, Math.max(0, normalScore)), economic_weight: null }
  }

  const weightedConfirmations = confirmations * profile.economic_weight
  const denominator = weightedConfirmations + conflicts + 1
  const weightedScore = denominator > 0 ? weightedConfirmations / denominator : 0

  return {
    score: Math.min(1, Math.max(0, weightedScore)),
    economic_weight: profile.economic_weight,
  }
}
