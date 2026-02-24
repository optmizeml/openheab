/**
 * ExecutionOS V4 — Responsibility contracts. Goals/intents derived internally. No execution.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { CompiledGoal } from '@/lib/goals/goal-compiler'

export type ScopeType = 'life_area' | 'subject' | 'action_family'
export type AuthorityLevel = 'monitor' | 'maintain' | 'repair' | 'optimize'
export type EscalationMode = 'none' | 'notify' | 'block'

export interface ResponsibilityContractRow {
  id: string
  organization_id: string
  scope_type: ScopeType
  scope_hash: string
  authority_level: AuthorityLevel
  auto_authority: boolean
  escalation_mode: EscalationMode
  active: boolean
  created_at: string
  updated_at: string
}

export interface CreateContractParams {
  organization_id: string
  scope_type: ScopeType
  scope_hash: string
  authority_level?: AuthorityLevel
  auto_authority?: boolean
  escalation_mode?: EscalationMode
}

export interface DerivedGoalDefinition {
  compiled: CompiledGoal
  description: string
}

const AUTHORITY_TO_GOAL: Record<AuthorityLevel, { goal_type: CompiledGoal['goal_type']; description: string }> = {
  monitor: { goal_type: 'custom', description: 'Monitor scope' },
  maintain: { goal_type: 'custom', description: 'Maintain scope' },
  repair: { goal_type: 'custom', description: 'Repair scope' },
  optimize: { goal_type: 'custom', description: 'Optimize scope' },
}

/**
 * Derive deterministic goal definitions from a contract. Does not create or execute anything.
 */
export function deriveGoalsFromContract(contract: ResponsibilityContractRow): DerivedGoalDefinition[] {
  const { goal_type, description } = AUTHORITY_TO_GOAL[contract.authority_level]
  const life_area = scopeHashToLifeArea(contract.scope_type, contract.scope_hash)
  const templates = goal_type === 'custom' ? ['maintain_generic'] : getTemplatesForGoalType(goal_type)
  return [
    {
      compiled: {
        goal_type,
        life_area,
        required_intent_templates: templates,
      },
      description,
    },
  ]
}

function scopeHashToLifeArea(scopeType: ScopeType, _scopeHash: string): CompiledGoal['life_area'] {
  if (scopeType === 'life_area') return 'work'
  return 'work'
}

function getTemplatesForGoalType(goalType: CompiledGoal['goal_type']): string[] {
  const map: Record<string, string[]> = {
    billing_access: ['maintain_billing_alignment', 'monitor_subscription_cancellations', 'guard_failed_payments_access'],
    support_resolution: ['complete_support_ticket', 'maintain_ticket_sla'],
    deployment_health: ['maintain_deployment_health', 'monitor_deployment_status'],
    lead_response: ['complete_lead_response', 'monitor_lead_priority'],
    custom: ['maintain_generic'],
  }
  return map[goalType] ?? map.custom
}

export async function createResponsibilityContract(
  supabase: SupabaseClient,
  params: CreateContractParams
): Promise<{ id: string }> {
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('responsibility_contracts')
    .insert({
      organization_id: params.organization_id,
      scope_type: params.scope_type,
      scope_hash: params.scope_hash,
      authority_level: params.authority_level ?? 'monitor',
      auto_authority: params.auto_authority ?? false,
      escalation_mode: params.escalation_mode ?? 'notify',
      active: true,
      updated_at: now,
    })
    .select('id')
    .single()
  if (error) throw error
  return { id: (data as { id: string }).id }
}

export async function listContractsForOrg(
  supabase: SupabaseClient,
  orgId: string
): Promise<ResponsibilityContractRow[]> {
  const { data } = await supabase
    .from('responsibility_contracts')
    .select('*')
    .eq('organization_id', orgId)
    .eq('active', true)
  return (data ?? []) as ResponsibilityContractRow[]
}

export async function revokeContract(supabase: SupabaseClient, contractId: string): Promise<void> {
  await supabase
    .from('responsibility_contracts')
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq('id', contractId)
}

/**
 * Ensure derived goal + intents exist for a contract (inactive). Does not activate or execute.
 */
export async function ensureDerivedGoalsForContract(
  supabase: SupabaseClient,
  orgId: string,
  contract: ResponsibilityContractRow
): Promise<void> {
  try {
    const { data: existing } = await supabase
      .from('operator_goals')
      .select('id')
      .eq('organization_id', orgId)
      .eq('responsibility_contract_id', contract.id)
      .maybeSingle()
    if (existing) return

    const defs = deriveGoalsFromContract(contract)
    if (!defs.length) return
    const def = defs[0]
    const { createGoalWithIntents } = await import('@/lib/goals/goal-activation')
    await createGoalWithIntents(supabase, orgId, def.compiled, def.description, {
      responsibility_contract_id: contract.id,
    })
  } catch {
    // Column responsibility_contract_id may not exist before migration 263
  }
}
