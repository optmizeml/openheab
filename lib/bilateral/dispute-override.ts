/**
 * BILATERAL TRUST NETWORK — SECTION 4: Dispute elimination mode
 * If both orgs trust ExecutionOS: dispute_override_rules → executionos_final makes ExecutionOS state the final decision.
 */

import { createClient } from '@/lib/supabase/server'
import type { SubjectType, FallbackMode } from './types'

export async function getDisputeFallbackMode(
  organizationId: string,
  subjectType: SubjectType
): Promise<FallbackMode> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('dispute_override_rules')
    .select('fallback_mode')
    .eq('organization_id', organizationId)
    .eq('subject_type', subjectType)
    .single()

  return (data?.fallback_mode as FallbackMode) ?? 'manual_review'
}

export async function isExecutionOsFinal(organizationId: string, subjectType: SubjectType): Promise<boolean> {
  const mode = await getDisputeFallbackMode(organizationId, subjectType)
  return mode === 'executionos_final'
}

export async function upsertDisputeOverrideRule(
  organizationId: string,
  subjectType: SubjectType,
  fallbackMode: FallbackMode
): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('dispute_override_rules')
    .upsert(
      {
        organization_id: organizationId,
        subject_type: subjectType,
        fallback_mode: fallbackMode,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,subject_type' }
    )
}
