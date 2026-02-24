/**
 * ExecutionOS v3.4 — Create goal + child intents (inactive), bind, return goal_id and intent_ids.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import type { CompiledGoal } from '@/lib/goals/goal-compiler'
import { getIntentTemplatesForGoalType, getIntentTemplate } from '@/lib/goals/intent-templates'
import type { GoalType } from '@/lib/goals/intent-templates'
import { getOrCreateLifeAreaForOrg } from '@/lib/operator/life-areas'

export interface CreateGoalResult {
  goal_id: string
  intent_ids: string[]
  life_area_id: string
}

const LIFE_AREA_MAP: Record<string, 'work' | 'personal' | 'finance' | 'support'> = {
  work: 'work',
  personal: 'personal',
  finance: 'finance',
  support: 'support',
}

/**
 * Create operator_goal (inactive) and child intents (inactive), bind them. Deterministic.
 */
export async function createGoalWithIntents(
  supabase: SupabaseClient,
  organizationId: string,
  compiled: CompiledGoal,
  description: string,
  options?: { createdViaObserver?: boolean; responsibility_contract_id?: string }
): Promise<CreateGoalResult> {
  const lifeAreaType = LIFE_AREA_MAP[compiled.life_area] ?? 'work'
  const life_area_id = (await getOrCreateLifeAreaForOrg(supabase, organizationId, lifeAreaType)) ?? ''
  if (!life_area_id) throw new Error('Life area not found')

  const now = new Date().toISOString()
  const insertRow: Record<string, unknown> = {
    organization_id: organizationId,
    goal_type: compiled.goal_type,
    description,
    life_area_id,
    approval_mode: 'confirm_once',
    active: false,
    created_via_observer: options?.createdViaObserver ?? false,
    updated_at: now,
  }
  if (options?.responsibility_contract_id) insertRow.responsibility_contract_id = options.responsibility_contract_id
  const { data: goalRow, error: goalErr } = await supabase
    .from('operator_goals')
    .insert(insertRow)
    .select('id')
    .single()

  if (goalErr || !goalRow) throw new Error('Failed to create goal')
  const goal_id = (goalRow as { id: string }).id

  const intent_ids: string[] = []
  const templateIds = compiled.required_intent_templates.length
    ? compiled.required_intent_templates
    : ['maintain_generic']

  for (const templateId of templateIds) {
    const template = getIntentTemplate(compiled.goal_type as GoalType, templateId) ?? getIntentTemplate('custom', 'maintain_generic')
    if (!template) continue
    const subject_fingerprint = `goal:${goal_id}:${template.template_id}`
    const subject_hash = computeSubjectHash(template.subject_type, subject_fingerprint)
    const { data: intentRow, error: intentErr } = await supabase
      .from('intents')
      .insert({
        organization_id: organizationId,
        subject_type: template.subject_type,
        subject_fingerprint,
        subject_hash,
        intent_type: template.intent_type,
        desired_state_json: { goal_id, template_id: template.template_id, description: template.description },
        allowed_planes: ['connectors', 'sidecar', 'runtime_node'],
        risk_threshold: 0.5,
        approval_mode: 'confirm_once',
        escalation_mode: 'notify',
        active: false,
        authority_granted: false,
      })
      .select('id')
      .single()

    if (!intentErr && intentRow) {
      intent_ids.push((intentRow as { id: string }).id)
      await supabase.from('goal_bindings').insert({ goal_id, intent_id: (intentRow as { id: string }).id })
    }
  }

  for (const intent_id of intent_ids) {
    await supabase.from('intent_life_area').upsert({ intent_id, life_area_id }, { onConflict: 'intent_id' })
  }

  return { goal_id, intent_ids, life_area_id }
}

/**
 * Activate goal and all bound intents (active=true, authority_granted=true).
 */
export async function activateGoalAndIntents(
  supabase: SupabaseClient,
  organizationId: string,
  goalId: string
): Promise<void> {
  const now = new Date().toISOString()
  await supabase
    .from('operator_goals')
    .update({ active: true, updated_at: now })
    .eq('id', goalId)
    .eq('organization_id', organizationId)

  const { data: bindings } = await supabase
    .from('goal_bindings')
    .select('intent_id')
    .eq('goal_id', goalId)
  const ids = (bindings ?? []) as { intent_id: string }[]
  for (const { intent_id } of ids) {
    await supabase
      .from('intents')
      .update({ active: true, authority_granted: true, updated_at: now })
      .eq('id', intent_id)
      .eq('organization_id', organizationId)
  }
}
