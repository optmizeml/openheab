/**
 * ExecutionOS v3 — Skill compiler. When same action_family repeated 3+ times, low conflict, same subject pattern:
 * compile into deterministic skill. Store in operator_skills. Auto-run when reliance >= reliable, role = executor, drift low.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getActionFamily } from '@/lib/coordination/action-family'

const MIN_SAMPLES = 3
const MAX_CONFLICT_RATE = 0.2

export interface SkillCompilationInput {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  subjectHash: string
  actionKey: string
  plane: string
  success: boolean
}

export interface CompiledSkillRow {
  subject_type: string
  trigger_state: string
  desired_state: string
  preferred_planes: string[]
  allowed_action_keys: string[]
  action_family: string
  safety_requirements: Record<string, unknown>
  confidence: number
  samples: number
}

/**
 * Count successful runs per (org, subject_hash, action_family) and conflict count from role memory.
 * If samples >= 3 and conflict rate low, return compilation candidate.
 */
export async function tryCompileSkill(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string,
  subjectType: string,
  subjectFingerprint: string
): Promise<CompiledSkillRow | null> {
  const actionFamily = getActionFamily('update_state')
  const { data: roleRows } = await supabase
    .from('subject_role_memory')
    .select('executions, conflicts, action_family')
    .eq('subject_hash', subjectHash)
    .eq('action_family', actionFamily)

  const rows = (roleRows ?? []) as Array<{ executions: number; conflicts: number; action_family: string }>
  const totalExecutions = rows.reduce((s, r) => s + (r.executions ?? 0), 0)
  const totalConflicts = rows.reduce((s, r) => s + (r.conflicts ?? 0), 0)
  const conflictRate = totalExecutions > 0 ? totalConflicts / totalExecutions : 0

  if (totalExecutions < MIN_SAMPLES || conflictRate > MAX_CONFLICT_RATE) {
    return null
  }

  const trigger_state = `subject:${subjectType}`
  const desired_state = 'aligned'
  const confidence = Math.min(0.9, 0.5 + totalExecutions * 0.1 - totalConflicts * 0.2)

  return {
    subject_type: subjectType,
    trigger_state,
    desired_state,
    preferred_planes: ['connectors', 'sidecar', 'runtime_node'],
    allowed_action_keys: ['update_state', 'repair_drift'],
    action_family: actionFamily,
    safety_requirements: { non_destructive_only: true, min_reliance: 'reliable' },
    confidence,
    samples: totalExecutions,
  }
}

/**
 * Upsert operator_skills row from compiled skill. Idempotent by (org, subject_type, trigger_state).
 */
export async function upsertCompiledSkill(
  supabase: SupabaseClient,
  organizationId: string,
  compiled: CompiledSkillRow
): Promise<string | null> {
  const { data: existing } = await supabase
    .from('operator_skills')
    .select('id, samples, confidence')
    .eq('organization_id', organizationId)
    .eq('subject_type', compiled.subject_type)
    .eq('trigger_state', compiled.trigger_state)
    .maybeSingle()

  const name = `v3_${compiled.subject_type}_${compiled.action_family}`.slice(0, 64)
  const payload = {
    organization_id: organizationId,
    name,
    subject_type: compiled.subject_type,
    trigger_state: compiled.trigger_state,
    desired_state: compiled.desired_state,
    preferred_planes: compiled.preferred_planes,
    allowed_action_keys: compiled.allowed_action_keys,
    compiled_plan_template: {},
    confidence: compiled.confidence,
    samples: compiled.samples,
    action_family: compiled.action_family,
    safety_requirements: compiled.safety_requirements,
    last_used_at: null,
  }

  if (existing) {
    const prev = existing as { id: string; samples: number; confidence: number }
    if (compiled.samples <= prev.samples) return prev.id
    await supabase
      .from('operator_skills')
      .update({
        samples: compiled.samples,
        confidence: compiled.confidence,
        action_family: compiled.action_family,
        safety_requirements: compiled.safety_requirements,
      })
      .eq('id', prev.id)
    return prev.id
  }

  const { data: inserted, error } = await supabase
    .from('operator_skills')
    .insert({
      ...payload,
      version: 1,
    })
    .select('id')
    .single()

  if (error) return null
  return (inserted as { id: string })?.id ?? null
}
