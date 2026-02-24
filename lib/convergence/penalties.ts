/**
 * ECOSYSTEM CONVERGENCE LAYER — Penalty Application
 * Applies convergence policy penalties to authority, settlement, and state operations.
 */

import { createClient } from '@/lib/supabase/server'
import type { ConvergencePolicy } from './types'

/**
 * Get convergence policy penalties for an organization/system/workflow.
 */
export async function getConvergencePenalties(params: {
  organizationId: string
  externalSystem?: string
  workflowName?: string
}): Promise<ConvergencePolicy['penalties']> {
  const supabase = await createClient()
  
  // Get current policy from workflow state
  const { data: workflow } = await supabase
    .from('verified_workflows')
    .select('default_required, default_gate_mode')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem ?? '')
    .eq('workflow_name', params.workflowName ?? '')
    .single()
  
  if (!workflow) {
    return {
      fastPathDisabled: false,
      verificationClassIncrease: 0,
      settlementDelayBias: 0,
    }
  }
  
  // Get latest policy from history
  const { data: policyHistory } = await supabase
    .from('convergence_policy_history')
    .select('new_policy')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem ?? '')
    .eq('workflow_name', params.workflowName ?? '')
    .order('effective_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  
  if (policyHistory) {
    const policy = (policyHistory as any).new_policy as ConvergencePolicy
    return policy.penalties
  }
  
  return {
    fastPathDisabled: false,
    verificationClassIncrease: 0,
    settlementDelayBias: 0,
  }
}

/**
 * Check if fast path should be disabled due to penalties.
 */
export async function shouldDisableFastPath(params: {
  organizationId: string
  externalSystem?: string
  workflowName?: string
}): Promise<boolean> {
  const penalties = await getConvergencePenalties(params)
  
  // Check if penalty expired
  if (penalties.fastPathDisabled) {
    const supabase = await createClient()
    const { data: policyHistory } = await supabase
      .from('convergence_policy_history')
      .select('effective_at, new_policy')
      .eq('organization_id', params.organizationId)
      .eq('external_system', params.externalSystem ?? '')
      .eq('workflow_name', params.workflowName ?? '')
      .order('effective_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    
    if (policyHistory) {
      const policy = (policyHistory as any).new_policy as ConvergencePolicy
      if (policy.reviewAt) {
        const reviewDate = new Date(policy.reviewAt).getTime()
        if (Date.now() > reviewDate) {
          return false // Penalty expired
        }
      }
    }
  }
  
  return penalties.fastPathDisabled
}

/**
 * Get verification class increase penalty.
 */
export async function getVerificationClassIncrease(params: {
  organizationId: string
  externalSystem?: string
  workflowName?: string
}): Promise<number> {
  const penalties = await getConvergencePenalties(params)
  return penalties.verificationClassIncrease
}

/**
 * Get settlement delay bias (additional hours before irreversible).
 */
export async function getSettlementDelayBias(params: {
  organizationId: string
  externalSystem?: string
  workflowName?: string
}): Promise<number> {
  const penalties = await getConvergencePenalties(params)
  return penalties.settlementDelayBias
}
