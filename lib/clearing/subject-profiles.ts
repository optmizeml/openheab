/**
 * ExecutionOS v2 — Subject Profiles. Deterministic profile lookup.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type SubjectProfileType =
  | 'payments_profile'
  | 'subscription_profile'
  | 'logistics_profile'
  | 'support_profile'
  | 'billing_profile'
  | 'dev_workspace'

export interface SubjectProfile {
  subject_hash: string
  profile_type: SubjectProfileType
  economic_weight: number | null
}

/**
 * Get subject profile (deterministic lookup).
 */
export async function getSubjectProfile(
  supabase: SupabaseClient,
  subjectHash: string
): Promise<SubjectProfile | null> {
  const { data } = await supabase
    .from('subject_profiles')
    .select('subject_hash, profile_type, economic_weight')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  if (!data) return null

  return {
    subject_hash: data.subject_hash,
    profile_type: data.profile_type as SubjectProfileType,
    economic_weight: data.economic_weight ? Number(data.economic_weight) : null,
  }
}
