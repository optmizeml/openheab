/**
 * ExecutionOS v3.1 — Pattern observer. Track execution patterns; mark candidate skills when >= 3 samples, conflict <= 0.2.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getActionFamily } from '@/lib/coordination/action-family'
import { computeOrgIdHash } from '@/lib/coordination/subject-hash'
import { recordExecution } from '@/lib/coordination/role-learning'

const MIN_SAMPLES = 3
const MAX_CONFLICT_RATE = 0.2

/**
 * Record an execution pattern. Updates role memory; if samples >= 3 and conflict rate low, upserts skill_suggestions as pending.
 */
export async function observeExecutionPattern(
  supabase: SupabaseClient,
  orgId: string,
  subjectHash: string,
  actionKey: string,
  options: { subjectType?: string; subjectFingerprint?: string; success?: boolean } = {}
): Promise<void> {
  const actionFamily = getActionFamily(actionKey)
  const orgIdHash = computeOrgIdHash(orgId)
  await recordExecution(supabase, subjectHash, orgIdHash, actionFamily as 'update_state' | 'repair_state' | 'publish_proof' | 'assign_owner' | 'comment_only')

  const { data: row } = await supabase
    .from('subject_role_memory')
    .select('executions, conflicts')
    .eq('subject_hash', subjectHash)
    .eq('org_id_hash', orgIdHash)
    .eq('action_family', actionFamily)
    .maybeSingle()

  const executions = (row as { executions?: number } | null)?.executions ?? 0
  const conflicts = (row as { conflicts?: number } | null)?.conflicts ?? 0
  const rate = executions > 0 ? conflicts / executions : 0

  if (executions < MIN_SAMPLES || rate > MAX_CONFLICT_RATE) return

  const subjectType = options.subjectType ?? 'unknown'
  const subjectFingerprint = options.subjectFingerprint ?? ''
  const now = new Date().toISOString()

  try {
    await supabase
      .from('skill_suggestions')
      .upsert(
        {
          organization_id: orgId,
          subject_hash: subjectHash,
          subject_type: subjectType,
          subject_fingerprint: subjectFingerprint,
          action_family: actionFamily,
          samples: executions,
          conflicts,
          status: 'pending',
          updated_at: now,
        },
        { onConflict: 'organization_id,subject_hash,action_family' }
      )
  } catch {
    // Best-effort; ignore
  }
}
