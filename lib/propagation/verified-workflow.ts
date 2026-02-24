/**
 * DEPENDENCY PROPAGATION LAYER - Verified Workflows
 *
 * PHASE 1: Systems declare workflows that REQUIRE verification.
 */

import { createClient } from '@/lib/supabase/server'

export type BehaviorWithoutVerification = 'manual_review' | 'delay' | 'reject'
export type MinimumTrustTier = 'trusted' | 'normal' | 'unknown'

export interface VerifiedWorkflow {
  id: string
  systemName: string
  workflowName: string
  requiredAttestationTypes: string[]
  minimumTrustTier: MinimumTrustTier
  behaviorWithoutVerification: BehaviorWithoutVerification
  industryMode?: string
  /** NPE: set by CRON when network converges on required/gate */
  defaultGateMode?: boolean
  defaultRequired?: boolean
  riskCategory?: string
  createdAt: Date
  updatedAt: Date
}

export interface RegisterWorkflowInput {
  system: string
  workflowName: string
  requiredAttestationTypes: string[]
  minimumTrustTier?: MinimumTrustTier
  behaviorWithoutVerification?: BehaviorWithoutVerification
  industryMode?: string
}

/**
 * Register or update a verified workflow
 */
export async function registerWorkflow(input: RegisterWorkflowInput): Promise<VerifiedWorkflow> {
  const supabase = await createClient()

  const row = {
    system_name: input.system,
    workflow_name: input.workflowName,
    required_attestation_types: input.requiredAttestationTypes,
    minimum_trust_tier: input.minimumTrustTier ?? 'unknown',
    behavior_without_verification: input.behaviorWithoutVerification ?? 'manual_review',
    industry_mode: input.industryMode ?? null,
  }

  const { data, error } = await supabase
    .from('verified_workflows')
    .upsert(row, { onConflict: 'system_name,workflow_name' })
    .select()
    .single()

  if (error) throw new Error(`Failed to register workflow: ${error.message}`)
  return mapToVerifiedWorkflow(data)
}

/**
 * Get workflow requirements by system and workflow name
 */
export async function getWorkflowRequirements(
  system: string,
  workflowName: string
): Promise<VerifiedWorkflow | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('verified_workflows')
    .select('*')
    .eq('system_name', system)
    .eq('workflow_name', workflowName)
    .single()

  if (error || !data) return null
  return mapToVerifiedWorkflow(data)
}

/**
 * Get workflow requirements by workflow identifier (e.g. "system/workflow")
 */
export async function getWorkflowRequirementsBySlug(
  workflowSlug: string
): Promise<VerifiedWorkflow | null> {
  const [system, workflowName] = workflowSlug.includes('/')
    ? workflowSlug.split('/')
    : [workflowSlug, 'default']
  return getWorkflowRequirements(system, workflowName)
}

function mapToVerifiedWorkflow(row: any): VerifiedWorkflow {
  return {
    id: row.id,
    systemName: row.system_name,
    workflowName: row.workflow_name,
    requiredAttestationTypes: row.required_attestation_types ?? [],
    minimumTrustTier: row.minimum_trust_tier,
    behaviorWithoutVerification: row.behavior_without_verification,
    industryMode: row.industry_mode ?? undefined,
    defaultGateMode: row.default_gate_mode ?? undefined,
    defaultRequired: row.default_required ?? undefined,
    riskCategory: row.risk_category ?? undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
