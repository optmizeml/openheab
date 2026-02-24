/**
 * Operator Skill Library — record skill_runs (planned -> enqueued -> succeeded/failed/...).
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type SkillRunStatus =
  | 'planned'
  | 'enqueued'
  | 'skipped_by_contract'
  | 'blocked_by_scope'
  | 'failed'
  | 'succeeded'

export async function recordSkillRun(
  supabase: SupabaseClient,
  params: {
    organizationId: string
    skillId: string
    executionEventId?: string | null
    intentId?: string | null
    plane: string
    status: SkillRunStatus
    reasonCode?: string | null
  }
): Promise<string> {
  const { data, error } = await supabase
    .from('skill_runs')
    .insert({
      organization_id: params.organizationId,
      skill_id: params.skillId,
      execution_event_id: params.executionEventId ?? null,
      intent_id: params.intentId ?? null,
      plane: params.plane,
      status: params.status,
      reason_code: params.reasonCode ?? null,
    })
    .select('id')
    .single()
  if (error) throw error
  return (data as { id: string }).id
}

export async function updateSkillRunStatus(
  supabase: SupabaseClient,
  runId: string,
  status: SkillRunStatus,
  reasonCode?: string | null
): Promise<void> {
  await supabase.from('skill_runs').update({ status, reason_code: reasonCode ?? null }).eq('id', runId)
}

export async function touchSkillLastUsed(supabase: SupabaseClient, skillId: string): Promise<void> {
  await supabase
    .from('operator_skills')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', skillId)
}
