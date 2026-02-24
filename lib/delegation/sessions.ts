/**
 * MDCE — Delegated completion session access
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { DelegatedCompletionSessionRow } from './types'
import type { AttentionLevel } from '@/lib/attention/attention-level'

/**
 * Fetch active sessions due for check (next_check_at <= now).
 */
export async function getDueDelegatedSessions(
  supabase: SupabaseClient,
  limit: number = 50
): Promise<DelegatedCompletionSessionRow[]> {
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('delegated_completion_sessions')
    .select('*')
    .eq('status', 'active')
    .lte('next_check_at', now)
    .order('next_check_at', { ascending: true })
    .limit(limit)
  if (error) return []
  return (data ?? []) as DelegatedCompletionSessionRow[]
}

/**
 * Update session after progress (timestamps, status).
 */
export async function updateSession(
  supabase: SupabaseClient,
  sessionId: string,
  updates: {
    status?: DelegatedCompletionSessionRow['status']
    last_progress_at?: string | null
    next_check_at?: string
    updated_at?: string
  }
): Promise<void> {
  await supabase
    .from('delegated_completion_sessions')
    .update({
      ...updates,
      updated_at: updates.updated_at ?? new Date().toISOString(),
    })
    .eq('id', sessionId)
}

/**
 * Create or get existing active session (one per subject).
 * If a row exists for this subject (any status), update to active and return it.
 */
export async function ensureActiveSession(
  supabase: SupabaseClient,
  params: {
    organizationId: string
    subjectType: string
    subjectFingerprint: string
    intentId?: string | null
    attentionLevelSnapshot: AttentionLevel
    completionGoalState?: string
  }
): Promise<DelegatedCompletionSessionRow | null> {
  const now = new Date().toISOString()
  const { data: existing } = await supabase
    .from('delegated_completion_sessions')
    .select('*')
    .eq('organization_id', params.organizationId)
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .maybeSingle()

  if (existing) {
    const { data: updated, error } = await supabase
      .from('delegated_completion_sessions')
      .update({
        status: 'active',
        intent_id: params.intentId ?? existing.intent_id,
        attention_level_snapshot: params.attentionLevelSnapshot,
        last_progress_at: null,
        next_check_at: now,
        completion_goal_state: params.completionGoalState ?? existing.completion_goal_state,
        updated_at: now,
      })
      .eq('id', existing.id)
      .select('*')
      .single()
    if (error) return null
    return updated as DelegatedCompletionSessionRow
  }

  const { data: inserted, error } = await supabase
    .from('delegated_completion_sessions')
    .insert({
      organization_id: params.organizationId,
      subject_type: params.subjectType,
      subject_fingerprint: params.subjectFingerprint,
      intent_id: params.intentId ?? null,
      status: 'active',
      attention_level_snapshot: params.attentionLevelSnapshot,
      last_progress_at: null,
      next_check_at: now,
      completion_goal_state: params.completionGoalState ?? 'completed',
      max_lifetime_hours: 72,
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single()

  if (error) return null
  return inserted as DelegatedCompletionSessionRow
}
