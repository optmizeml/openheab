/**
 * AOR — Role learning. Record execution/confirmation/conflict and infer role (deterministic).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getActionFamily, type ActionFamily } from './action-family'

export type InferredRole = 'executor' | 'confirmer' | 'observer'

const EXECUTOR_MIN_EXECUTIONS = 5
const EXECUTOR_CONFLICT_RATE_MAX = 0.15
const CONFIRMER_MIN_CONFIRMATIONS = 5
const DOWNGRADE_CONFLICTS = 3
const DOWNGRADE_CONFLICT_RATE = 0.3
const EXECUTOR_STABLE_EXECUTIONS = 20
const EXECUTOR_STABLE_CONFLICT_RATE = 0.05

function inferRole(row: {
  executions: number
  confirmations: number
  conflicts: number
  role: InferredRole | null
}): InferredRole {
  const conflictRate = row.executions > 0 ? row.conflicts / row.executions : 0

  if (row.role === 'executor' && row.conflicts >= DOWNGRADE_CONFLICTS && conflictRate > DOWNGRADE_CONFLICT_RATE) {
    return 'observer'
  }

  if (
    row.executions >= EXECUTOR_MIN_EXECUTIONS &&
    row.executions > row.confirmations &&
    conflictRate < EXECUTOR_CONFLICT_RATE_MAX
  ) {
    return 'executor'
  }

  if (row.confirmations >= CONFIRMER_MIN_CONFIRMATIONS && row.executions < row.confirmations) {
    return 'confirmer'
  }

  return 'observer'
}

async function upsertAndRecalcRole(
  supabase: SupabaseClient,
  subjectHash: string,
  orgIdHash: string,
  actionFamily: ActionFamily,
  update: Partial<{ executions: number; confirmations: number; conflicts: number }>
): Promise<void> {
  const now = new Date().toISOString()

  const { data: existing } = await supabase
    .from('subject_role_memory')
    .select('executions, confirmations, conflicts, role')
    .eq('subject_hash', subjectHash)
    .eq('org_id_hash', orgIdHash)
    .eq('action_family', actionFamily)
    .maybeSingle()

  const prev = (existing as { executions?: number; confirmations?: number; conflicts?: number; role?: string } | null) ?? {}
  const executions = (prev.executions ?? 0) + (update.executions ?? 0)
  const confirmations = (prev.confirmations ?? 0) + (update.confirmations ?? 0)
  const conflicts = (prev.conflicts ?? 0) + (update.conflicts ?? 0)

  const newRole = inferRole({
    executions,
    confirmations,
    conflicts,
    role: (prev.role as InferredRole) ?? null,
  })

  await supabase.from('subject_role_memory').upsert(
    {
      subject_hash: subjectHash,
      org_id_hash: orgIdHash,
      action_family: actionFamily,
      executions,
      confirmations,
      conflicts,
      last_seen_at: now,
      role: newRole,
      updated_at: now,
    },
    { onConflict: 'subject_hash,org_id_hash,action_family' }
  )
}

export async function recordExecution(
  supabase: SupabaseClient,
  subjectHash: string,
  orgIdHash: string,
  actionFamily: ActionFamily
): Promise<void> {
  await upsertAndRecalcRole(supabase, subjectHash, orgIdHash, actionFamily, { executions: 1 })
}

export async function recordConfirmation(
  supabase: SupabaseClient,
  subjectHash: string,
  orgIdHash: string,
  actionFamily: ActionFamily
): Promise<void> {
  await upsertAndRecalcRole(supabase, subjectHash, orgIdHash, actionFamily, { confirmations: 1 })
}

export async function recordConflict(
  supabase: SupabaseClient,
  subjectHash: string,
  orgIdHash: string,
  actionFamily: ActionFamily
): Promise<void> {
  await upsertAndRecalcRole(supabase, subjectHash, orgIdHash, actionFamily, { conflicts: 1 })
}

export function inferRoleFromCounts(executions: number, confirmations: number, conflicts: number): InferredRole {
  return inferRole({ executions, confirmations, conflicts, role: null })
}
