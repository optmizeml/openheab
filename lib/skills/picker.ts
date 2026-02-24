/**
 * Operator Skill Library — pick skill for (subjectType, triggerState, desiredState).
 * Only skills whose allowed_action_keys are all permitted by scopes; prefer confidence and plane availability.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { isPlaneAllowedByScopes, type ExecutionPlane as ScopesExecutionPlane } from '@/lib/execution/scopes'
import type { ScopeBinding } from '@/lib/execution/scopes'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'

export interface OperatorSkillRow {
  id: string
  name: string
  version: number
  subject_type: string
  trigger_state: string
  desired_state: string
  preferred_planes: string[]
  allowed_action_keys: string[]
  compiled_plan_template: Record<string, unknown>
  confidence: number
  samples: number
}

export interface PickSkillInput {
  orgId: string
  subjectType: string
  triggerState: string
  desiredState: string
  behaviorMode?: 'verify' | 'assisted' | 'passive' | 'delegated'
  scopes: ScopeBinding[]
  availablePlanes: ExecutionPlane[]
}

export interface PickSkillResult {
  skill: OperatorSkillRow
  reason: string
}

/**
 * Check that every allowed_action_key is permitted by at least one scope binding.
 */
function allActionsAllowedByScopes(
  allowedActionKeys: string[],
  preferredPlanes: string[],
  scopes: ScopeBinding[]
): boolean {
  if (allowedActionKeys.length === 0) return false
  for (const plane of preferredPlanes as ExecutionPlane[]) {
    if (plane === 'none') continue
    const planeOk = isPlaneAllowedByScopes(plane as ScopesExecutionPlane, scopes)
    if (!planeOk) continue
    const allOk = allowedActionKeys.every((actionKey) =>
      scopes.some(
        (b) =>
          b.enabled &&
          (b.allowedPlanes.length === 0 || b.allowedPlanes.includes(plane)) &&
          (b.allowedActionKeys.length === 0 || b.allowedActionKeys.includes(actionKey))
      )
    )
    if (allOk) return true
  }
  return false
}

/**
 * Pick best skill for context. Returns null if none allowed or no match.
 */
export async function pickSkill(
  supabase: SupabaseClient,
  input: PickSkillInput
): Promise<PickSkillResult | null> {
  const { orgId, subjectType, triggerState, desiredState, behaviorMode = 'verify', scopes, availablePlanes } = input

  const { data: rows } = await supabase
    .from('operator_skills')
    .select('id, name, version, subject_type, trigger_state, desired_state, preferred_planes, allowed_action_keys, compiled_plan_template, confidence, samples')
    .eq('organization_id', orgId)
    .eq('subject_type', subjectType)
    .eq('trigger_state', triggerState)
    .eq('desired_state', desiredState)
    .order('confidence', { ascending: false })
    .order('samples', { ascending: false })
    .limit(20)

  if (!rows?.length) return null

  const delegated = behaviorMode === 'delegated'
  const minConfidence = delegated ? 0.9 : 0.5
  const minSamples = delegated ? 10 : 0

  const candidates = (rows as OperatorSkillRow[]).filter((s) => {
    if (s.confidence < minConfidence || s.samples < minSamples) return false
    if (!allActionsAllowedByScopes(s.allowed_action_keys ?? [], s.preferred_planes ?? [], scopes)) return false
    const preferred = (s.preferred_planes ?? []) as ExecutionPlane[]
    const hasAvailable = preferred.some((p) => availablePlanes.includes(p))
    return hasAvailable
  })

  if (candidates.length === 0) return null

  const planeOrder: ExecutionPlane[] = ['connectors', 'sidecar', 'runtime_node']
  const byPreferred = candidates.sort((a, b) => {
    const aFirst = (a.preferred_planes ?? [])[0] as ExecutionPlane | undefined
    const bFirst = (b.preferred_planes ?? [])[0] as ExecutionPlane | undefined
    const aIdx = aFirst ? planeOrder.indexOf(aFirst) : 999
    const bIdx = bFirst ? planeOrder.indexOf(bFirst) : 999
    if (aIdx !== bIdx) return aIdx - bIdx
    return (b.confidence ?? 0) - (a.confidence ?? 0)
  })

  const skill = byPreferred[0]
  return {
    skill,
    reason: `skill_match:${skill.name}:confidence=${skill.confidence}:samples=${skill.samples}`,
  }
}
