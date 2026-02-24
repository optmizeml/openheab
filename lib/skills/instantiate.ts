/**
 * Operator Skill Library — instantiate ExecutionPlan from skill + bindings.
 * Placeholders only; max 30 steps; every step action_key in allowed_action_keys.
 */

import type { PlanEngineOutput, ExecutionPlane, ExecutionPlanStep } from '@/lib/execution/plan/plan-engine'
import type { OperatorSkillRow } from './picker'
import { validateTemplatePayload } from './template'

const MAX_STEPS = 30

const NON_DESTRUCTIVE_ACTION_KEYS = ['comment', 'note', 'message', 'attach_reference', 'repair_drift']

export interface InstantiateInput {
  skill: OperatorSkillRow
  subjectFingerprint: string
  executionEventId?: string | null
  verifyUrl?: string | null
  receiptHash?: string | null
  closureBlockCompact?: string | null
  connectionId?: string | null
  deviceId?: string | null
  /** When true (guardian degraded), only emit non-destructive steps. */
  nonDestructiveOnly?: boolean
}

const PLACEHOLDERS: Record<string, string> = {
  '{{subjectFingerprint}}': '',
  '{{executionEventId}}': '',
  '{{verifyUrl}}': '',
  '{{receiptHash}}': '',
  '{{closureBlockCompact}}': '',
  '{{connectionId}}': '',
  '{{deviceId}}': '',
}

function substitute(value: unknown, bindings: Record<string, string>): unknown {
  if (value === null || value === undefined) return value
  if (typeof value === 'string') {
    let s = value
    for (const [ph, replacement] of Object.entries(bindings)) {
      s = s.split(ph).join(replacement ?? '')
    }
    return s
  }
  if (Array.isArray(value)) return value.map((v) => substitute(v, bindings))
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      out[k] = substitute(v, bindings)
    }
    return out
  }
  return value
}

/**
 * Instantiate plan from skill. Returns manualLoginRequired true if required bindings missing.
 */
export function instantiatePlanFromSkill(input: InstantiateInput): PlanEngineOutput & { manualLoginRequired: boolean } {
  const {
    skill,
    subjectFingerprint,
    executionEventId = null,
    verifyUrl = null,
    receiptHash = null,
    closureBlockCompact = null,
    connectionId = null,
    deviceId = null,
    nonDestructiveOnly = false,
  } = input

  const template = skill.compiled_plan_template as {
    subject?: { subject_type?: string; subject_fingerprint_placeholder?: string }
    steps?: Array<{ actionKey: string; payload: Record<string, unknown>; nonDestructiveOnly: boolean }>
  } | null

  if (!template?.steps?.length) {
    return {
      plane: 'none',
      steps: [],
      manualLoginRequired: true,
      reason: 'skill_empty_template',
    }
  }

  const allowed = new Set(skill.allowed_action_keys ?? [])
  const steps: ExecutionPlanStep[] = []
  let rawSteps = template.steps.slice(0, MAX_STEPS)
  if (nonDestructiveOnly) {
    rawSteps = rawSteps.filter((s) => NON_DESTRUCTIVE_ACTION_KEYS.includes(String(s?.actionKey ?? '')))
    if (rawSteps.length === 0) {
      return { plane: 'none', steps: [], manualLoginRequired: false, reason: 'degraded_no_nondestructive' }
    }
  }

  const bindings: Record<string, string> = {
    '{{subjectFingerprint}}': subjectFingerprint ?? '',
    '{{executionEventId}}': executionEventId ?? '',
    '{{verifyUrl}}': verifyUrl ?? '',
    '{{receiptHash}}': receiptHash ?? '',
    '{{closureBlockCompact}}': closureBlockCompact ?? '',
    '{{connectionId}}': connectionId ?? '',
    '{{deviceId}}': deviceId ?? '',
  }

  let missingBinding = false
  for (const s of rawSteps) {
    const actionKey = String(s?.actionKey ?? '')
    if (!allowed.has(actionKey)) {
      return {
        plane: 'none',
        steps: [],
        manualLoginRequired: true,
        reason: 'skill_action_not_allowed',
      }
    }
    const payload = substitute(s.payload ?? {}, bindings) as Record<string, unknown>
    if (payload && typeof payload === 'object' && JSON.stringify(payload).includes('{{')) {
      missingBinding = true
    }
    steps.push({
      actionKey,
      payload: payload ?? {},
      nonDestructiveOnly: Boolean(s.nonDestructiveOnly),
    })
  }

  const preferred = (skill.preferred_planes ?? []) as ExecutionPlane[]
  const plane = preferred[0] ?? 'none'

  return {
    plane: plane === 'none' ? 'none' : plane,
    steps,
    manualLoginRequired: missingBinding || (plane === 'connectors' && !connectionId) || (plane !== 'connectors' && plane !== 'none' && !deviceId),
    reason: missingBinding ? 'skill_missing_bindings' : undefined,
  }
}

/**
 * Validate skill template has only allowed placeholders (for guardian).
 */
export function validateSkillTemplate(skill: OperatorSkillRow): { valid: boolean; reason?: string } {
  if (!validateTemplatePayload(skill.compiled_plan_template)) {
    return { valid: false, reason: 'skill_template_invalid_placeholders' }
  }
  const template = skill.compiled_plan_template as { steps?: Array<{ actionKey: string }> }
  const allowed = new Set(skill.allowed_action_keys ?? [])
  for (const s of template?.steps ?? []) {
    if (!allowed.has(s.actionKey)) {
      return { valid: false, reason: 'skill_step_action_not_in_allowed' }
    }
  }
  return { valid: true }
}
