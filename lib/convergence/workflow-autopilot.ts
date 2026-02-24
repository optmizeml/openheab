/**
 * ECOSYSTEM CONVERGENCE LAYER — Workflow Autopilot Upgrader
 * Automatically upgrades enforcement based on convergence policy.
 */

import { createClient } from '@/lib/supabase/server'
import { computeConvergencePolicy } from './convergence-engine'
import type { ConvergenceMetrics } from './types'
import { appendEvidenceLedgerEntry } from '@/lib/rrl/evidence-ledger'

/**
 * Apply convergence policy to workflow.
 * Updates workflow requirements, compliance status, and preferences.
 * Idempotent - reapplying same policy causes no writes.
 */
export async function applyConvergencePolicy(params: {
  organizationId: string
  externalSystem: string
  workflowName: string
  policy: ReturnType<typeof computeConvergencePolicy>
}): Promise<{ applied: boolean; changes: string[] }> {
  const supabase = await createClient()
  const changes: string[] = []
  
  // Get current state
  const { data: workflow } = await supabase
    .from('verified_workflows')
    .select('default_required, default_gate_mode')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()
  
  const { data: compliance } = await supabase
    .from('workflow_compliance_status')
    .select('authority_stage')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()
  
  const { data: delegated } = await supabase
    .from('delegated_workflows')
    .select('execution_mode')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()
  
  const { data: preference } = await supabase
    .from('operational_preferences')
    .select('system_mode')
    .eq('organization_id', params.organizationId)
    .eq('system_name', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()
  
  const oldState = {
    required: (workflow as any)?.default_required ?? false,
    gateMode: (workflow as any)?.default_gate_mode ?? false,
    authorityStage: (compliance as any)?.authority_stage ?? 'advisory',
    executionMode: (delegated as any)?.execution_mode ?? 'assist',
    systemMode: (preference as any)?.system_mode ?? 'active',
  }
  
  const newState = {
    required: params.policy.required,
    gateMode: params.policy.gateMode,
    authorityStage: params.policy.authorityStage,
    executionMode: params.policy.executionMode,
    systemMode: params.policy.systemModeTarget,
  }
  
  // Check if state changed
  const stateChanged = JSON.stringify(oldState) !== JSON.stringify(newState)
  
  if (!stateChanged) {
    return { applied: false, changes: [] } // Idempotent - no changes
  }
  
  // Update verified_workflows
  await supabase
    .from('verified_workflows')
    .upsert(
      {
        organization_id: params.organizationId,
        external_system: params.externalSystem,
        workflow_name: params.workflowName,
        default_required: params.policy.required,
        default_gate_mode: params.policy.gateMode,
      },
      {
        onConflict: 'organization_id,external_system,workflow_name',
      }
    )
  if (oldState.required !== newState.required || oldState.gateMode !== newState.gateMode) {
    changes.push('verified_workflows updated')
  }
  
  // Update workflow_compliance_status
  await supabase
    .from('workflow_compliance_status')
    .upsert(
      {
        organization_id: params.organizationId,
        external_system: params.externalSystem,
        workflow_name: params.workflowName,
        authority_stage: params.policy.authorityStage,
      },
      {
        onConflict: 'organization_id,external_system,workflow_name',
      }
    )
  if (oldState.authorityStage !== newState.authorityStage) {
    changes.push(`authority_stage: ${oldState.authorityStage} → ${newState.authorityStage}`)
  }
  
  // Update delegated_workflows
  await supabase
    .from('delegated_workflows')
    .upsert(
      {
        organization_id: params.organizationId,
        external_system: params.externalSystem,
        workflow_name: params.workflowName,
        execution_mode: params.policy.executionMode,
      },
      {
        onConflict: 'organization_id,external_system,workflow_name',
      }
    )
  if (oldState.executionMode !== newState.executionMode) {
    changes.push(`execution_mode: ${oldState.executionMode} → ${newState.executionMode}`)
  }
  
  // Update operational_preferences (system_mode)
  await supabase
    .from('operational_preferences')
    .upsert(
      {
        organization_id: params.organizationId,
        system_name: params.externalSystem,
        workflow_name: params.workflowName,
        system_mode: params.policy.systemModeTarget,
      },
      {
        onConflict: 'organization_id,system_name,workflow_name',
      }
    )
  if (oldState.systemMode !== newState.systemMode) {
    changes.push(`system_mode: ${oldState.systemMode} → ${newState.systemMode}`)
  }
  
  // Record in convergence_policy_history
  await supabase.from('convergence_policy_history').insert({
    organization_id: params.organizationId,
    external_system: params.externalSystem,
    workflow_name: params.workflowName,
    old_policy: oldState,
    new_policy: newState,
    reason_codes: params.policy.reasonCodes,
    metrics_digest: {
      // Store key metrics for audit
      compliance_rate: 'redacted',
      counterfactual_count: 'redacted',
    },
    effective_at: params.policy.effectiveAt,
  })
  
  // Append to evidence ledger (governance policy change as attestation)
  await appendEvidenceLedgerEntry({
    organizationId: params.organizationId,
    recordType: 'attestation',
    referenceId: `${params.organizationId}:${params.externalSystem}:${params.workflowName}`,
    payload: {
      old_state: oldState,
      new_state: newState,
      reasonCodes: params.policy.reasonCodes,
      effectiveAt: params.policy.effectiveAt,
    },
  })
  
  return { applied: true, changes }
}

/**
 * Collect metrics for convergence policy computation.
 */
export async function collectConvergenceMetrics(params: {
  organizationId: string
  externalSystem: string
  workflowName: string
}): Promise<ConvergenceMetrics> {
  const supabase = await createClient()
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  
  // Get participation class
  const { getParticipationClass } = await import('@/lib/gravity/participation')
  const participationClass = await getParticipationClass(params.organizationId)
  
  // Get operational cost
  const { computeOperationalCost } = await import('@/lib/gravity/cost-signal')
  const operationalCost = await computeOperationalCost({
    organizationId: params.organizationId,
    participationClass,
  })
  
  // Get reputation and compatibility
  const { getOperationalReputation } = await import('@/lib/gravity/reputation')
  const reputation = await getOperationalReputation(params.organizationId)
  
  // Count violations
  const { data: violations } = await supabase
    .from('operational_violations')
    .select('violation_type')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .gte('created_at', thirtyDaysAgo)
  
  const counterfactualCount = (violations ?? []).filter(
    (v: any) => v.violation_type === 'counterfactual_execution'
  ).length
  
  const bypassedCount = (violations ?? []).filter(
    (v: any) => v.violation_type === 'bypassed_executionos'
  ).length
  
  // Count contradictions
  const { data: contradictions } = await supabase
    .from('transaction_intents')
    .select('id')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('reason_code', 'CONTRADICTION')
    .gte('created_at', thirtyDaysAgo)
  
  // Get settlement finality mix
  const { data: settlements } = await supabase
    .from('settlement_records')
    .select('finality_level, settlement_status')
    .or(`org_a_id.eq.${params.organizationId},org_b_id.eq.${params.organizationId}`)
    .eq('settlement_status', 'settled')
    .gte('settled_at', thirtyDaysAgo)
  
  const finalityMix = {
    soft: (settlements ?? []).filter((s: any) => s.finality_level === 'soft').length,
    firm: (settlements ?? []).filter((s: any) => s.finality_level === 'firm').length,
    irreversible: (settlements ?? []).filter((s: any) => s.finality_level === 'irreversible').length,
  }
  
  // Get current workflow state
  const { data: workflow } = await supabase
    .from('verified_workflows')
    .select('default_required, default_gate_mode')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()
  
  const { data: compliance } = await supabase
    .from('workflow_compliance_status')
    .select('authority_stage')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()
  
  const { data: delegated } = await supabase
    .from('delegated_workflows')
    .select('execution_mode')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()
  
  const { data: preference } = await supabase
    .from('operational_preferences')
    .select('system_mode')
    .eq('organization_id', params.organizationId)
    .eq('system_name', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()
  
  // Calculate compliance rate (simplified - would need gate token usage tracking)
  const complianceRate = 0.95 // Placeholder - would calculate from gate token usage
  
  // Count must_rely events
  const { data: mustRelyEvents } = await supabase
    .from('execution_events')
    .select('id')
    .eq('organization_id', params.organizationId)
    .eq('reliance_level', 'must_rely')
    .gte('event_timestamp', thirtyDaysAgo)
  
  return {
    compliance_rate: complianceRate,
    counterfactual_execution_count: counterfactualCount,
    bypassed_executionos_count: bypassedCount,
    contradictions_30d: (contradictions ?? []).length,
    settlement_finality_mix: finalityMix,
    settlement_pending_over_10m: 0, // Would calculate from settlement records
    divergence_count: 0, // Would calculate from state_divergences
    reliance_window_violations: 0, // Would calculate from reliance_violations
    preparation_divergences: 0, // Would calculate from expectation_outcomes
    delivery_failure_rate: 0, // Would calculate from deliveries table
    participation_class: participationClass,
    operational_cost_estimate: operationalCost.total_cost_estimate,
    reputation_score: reputation.reputation_score,
    compatibility_score: 0.8, // Would calculate from counterparty_compatibility
    current_workflow_requirement_state: {
      required: (workflow as any)?.default_required ?? false,
      gateMode: (workflow as any)?.default_gate_mode ?? false,
      authority_stage: (compliance as any)?.authority_stage ?? 'advisory',
      execution_mode: (delegated as any)?.execution_mode ?? 'assist',
    },
    system_mode_preference: (preference as any)?.system_mode ?? 'active',
    must_rely_events_30d: (mustRelyEvents ?? []).length,
  }
}
