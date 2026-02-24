/**
 * ExecutionOS v2.3 — Parent subject dependency. Elevate to reconcile if parent diverged.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getSubjectDrift } from './drift-detection'
import { getRelianceForSubject } from '@/lib/reliance/engine'

/**
 * If any parent subject has drift_status diverged, return true (caller should use reconcile).
 */
export async function isParentDiverged(
  supabase: SupabaseClient,
  subjectHash: string
): Promise<boolean> {
  const { data: deps } = await supabase
    .from('subject_dependencies')
    .select('parent_subject_hash')
    .eq('child_subject_hash', subjectHash)

  if (!deps?.length) return false

  for (const d of deps) {
    const parentHash = (d as { parent_subject_hash: string }).parent_subject_hash
    const reliance = await getRelianceForSubject(supabase, parentHash)
    const drift = await getSubjectDrift(supabase, parentHash, reliance?.reliance_level ?? 'verify')
    if (drift === 'diverged') return true
  }
  return false
}
