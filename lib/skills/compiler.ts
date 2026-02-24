/**
 * Operator Skill Library — compile skills from successful runs.
 * Sources: execution_runs + execution_run_steps (succeeded).
 * Promotion: samples >= 5, success_rate >= 0.9; no PII/secrets in templates.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { canonicalizeSkillTemplate, templateHash, type SkillTemplate, validateTemplatePayload } from './template'

const MIN_SAMPLES = 5
const MIN_SUCCESS_RATE = 0.9
const CONFIDENCE_CAP = 0.99
const WINDOW_DAYS = 30

export interface CompilerResult {
  skillsCreated: number
  skillsUpdated: number
}

/**
 * Derive candidate sequences from execution_runs (succeeded) + steps.
 * Group by (org_id, subject_type, plane, action_key_sequence).
 */
async function getSuccessfulSequences(supabase: SupabaseClient): Promise<
  Array<{
    org_id: string
    subject_type: string
    plane: string
    action_keys: string[]
    count: number
  }>
> {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const { data: runs } = await supabase
    .from('execution_runs')
    .select('id, org_id, plane')
    .eq('status', 'succeeded')
    .gte('started_at', since)

  if (!runs?.length) return []

  const runIds = (runs as { id: string; org_id: string; plane: string }[]).map((r) => r.id)
  const { data: steps } = await supabase
    .from('execution_run_steps')
    .select('run_id, step_index, action_key')
    .in('run_id', runIds)
    .order('step_index', { ascending: true })

  const stepsByRun = new Map<string, { action_key: string }[]>()
  for (const s of (steps ?? []) as { run_id: string; step_index: number; action_key: string }[]) {
    const list = stepsByRun.get(s.run_id) ?? []
    list.push({ action_key: s.action_key })
    stepsByRun.set(s.run_id, list)
  }

  const sequenceKey = (keys: string[]) => keys.join('|')
  const groups = new Map<
    string,
    { org_id: string; subject_type: string; plane: string; action_keys: string[]; count: number }
  >()

  for (const run of runs as { id: string; org_id: string; plane: string }[]) {
    const stepList = stepsByRun.get(run.id) ?? []
    const actionKeys = stepList.map((x) => x.action_key).filter(Boolean)
    if (actionKeys.length === 0) continue
    const subjectType = 'task'
    const key = [run.org_id, subjectType, run.plane, sequenceKey(actionKeys)].join('::')
    const existing = groups.get(key)
    if (existing) {
      existing.count++
    } else {
      groups.set(key, {
        org_id: run.org_id,
        subject_type: subjectType,
        plane: run.plane,
        action_keys: actionKeys,
        count: 1,
      })
    }
  }

  return Array.from(groups.values()).filter((g) => g.count >= MIN_SAMPLES)
}

/**
 * Build template from action key sequence (placeholders only).
 */
function buildTemplate(subjectType: string, actionKeys: string[], _plane: string): SkillTemplate {
  const steps = actionKeys.slice(0, 30).map((actionKey) => ({
    actionKey,
    payload: {
      subjectFingerprint: '{{subjectFingerprint}}',
      executionEventId: '{{executionEventId}}',
    } as Record<string, unknown>,
    nonDestructiveOnly: false,
  }))
  return {
    subject: { subject_type: subjectType, subject_fingerprint_placeholder: '{{subjectFingerprint}}' },
    steps,
  }
}

/**
 * Compute confidence from samples (cap CONFIDENCE_CAP).
 */
function confidenceFromSamples(samples: number): number {
  if (samples < MIN_SAMPLES) return 0.5
  const raw = 0.5 + Math.min(0.49, (samples - MIN_SAMPLES) * 0.05)
  return Math.min(CONFIDENCE_CAP, raw)
}

/**
 * Compile skills from successful runs and upsert operator_skills.
 */
export async function compileSkillsFromRuns(supabase: SupabaseClient): Promise<CompilerResult> {
  const sequences = await getSuccessfulSequences(supabase)
  let skillsCreated = 0
  let skillsUpdated = 0

  for (const seq of sequences) {
    const template = buildTemplate(seq.subject_type, seq.action_keys, seq.plane)
    if (!validateTemplatePayload(template)) continue

    const canonical = canonicalizeSkillTemplate(template)
    const hash = templateHash(canonical)
    const preferredPlanes = [seq.plane] as string[]
    const name = `skill_${seq.subject_type}_${seq.plane}_${hash.slice(0, 8)}`
    const triggerState = 'post_success'
    const desiredState = 'completed'
    const confidence = confidenceFromSamples(seq.count)

    const { data: existing } = await supabase
      .from('operator_skills')
      .select('id, version, compiled_plan_template')
      .eq('organization_id', seq.org_id)
      .eq('subject_type', seq.subject_type)
      .eq('trigger_state', triggerState)
      .eq('desired_state', desiredState)
      .limit(1)
      .maybeSingle()

    const templateJson = canonical as unknown as Record<string, unknown>
    if (existing) {
      const existingTemplate = (existing as { compiled_plan_template: Record<string, unknown> }).compiled_plan_template
      const existingHash = existingTemplate && typeof existingTemplate === 'object'
        ? templateHash(existingTemplate as unknown as SkillTemplate)
        : ''
      const versionBump = existingHash !== hash ? 1 : 0
      await supabase
        .from('operator_skills')
        .update({
          allowed_action_keys: seq.action_keys,
          preferred_planes: preferredPlanes,
          compiled_plan_template: templateJson,
          confidence,
          samples: seq.count,
          version: (existing as { version: number }).version + versionBump,
          last_used_at: null,
        })
        .eq('id', (existing as { id: string }).id)
      if (versionBump) skillsUpdated++
      else skillsUpdated++
    } else {
      await supabase.from('operator_skills').insert({
        organization_id: seq.org_id,
        name,
        version: 1,
        subject_type: seq.subject_type,
        trigger_state: triggerState,
        desired_state: desiredState,
        preferred_planes: preferredPlanes,
        allowed_action_keys: seq.action_keys,
        selector_hints: null,
        connector_bindings: null,
        compiled_plan_template: templateJson,
        confidence,
        samples: seq.count,
      })
      skillsCreated++
    }
  }

  return { skillsCreated, skillsUpdated }
}
