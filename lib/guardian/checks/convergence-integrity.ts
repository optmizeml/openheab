/**
 * PROTOCOL GUARDIAN — CHECK 10: Convergence Integrity
 * If autopilot upgraded workflows but compliance did not improve in 14 days:
 * - Mark as "adversarial drift"
 * - Force gateMode + disable fast path
 * - Emit protocol integrity report warning
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'
import { setSystemProtocolMode } from '../mode'

export async function checkConvergenceIntegrity(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
  
  // Get policy upgrades from 14+ days ago
  const { data: oldPolicies } = await supabase
    .from('convergence_policy_history')
    .select('organization_id, external_system, workflow_name, new_policy, effective_at')
    .lte('effective_at', fourteenDaysAgo)
    .order('effective_at', { ascending: false })
  
  if (!oldPolicies || oldPolicies.length === 0) {
    return {
      name: 'convergence_integrity',
      result: 'pass',
      severity: 'info',
      description: 'No policy upgrades to check',
    }
  }
  
  const violations: Array<{ type: string; id: string; description: string }> = []
  
  for (const oldPolicy of oldPolicies) {
    const op = oldPolicy as any
    const policy = op.new_policy
    
    // Check if policy upgraded enforcement (required=true, gateMode=true, or executionMode upgrade)
    const wasUpgrade = policy.required || policy.gateMode || 
                      (policy.executionMode !== 'assist' && policy.executionMode !== 'execute')
    
    if (!wasUpgrade) continue
    
    // Get current compliance metrics
    const { collectConvergenceMetrics } = await import('@/lib/convergence/workflow-autopilot')
    const metrics = await collectConvergenceMetrics({
      organizationId: op.organization_id,
      externalSystem: op.external_system,
      workflowName: op.workflow_name,
    })
    
    // Check if compliance improved
    const complianceImproved = metrics.compliance_rate >= 0.8
    const violationsReduced = metrics.counterfactual_execution_count === 0 && 
                              metrics.bypassed_executionos_count === 0
    
    if (!complianceImproved || !violationsReduced) {
      // Adversarial drift detected
      violations.push({
        type: 'workflow',
        id: `${op.organization_id}:${op.external_system}:${op.workflow_name}`,
        description: `Policy upgraded 14+ days ago but compliance did not improve. Compliance: ${(metrics.compliance_rate * 100).toFixed(1)}%`,
      })
      
      // Force gateMode + disable fast path
      await supabase
        .from('verified_workflows')
        .upsert(
          {
            organization_id: op.organization_id,
            external_system: op.external_system,
            workflow_name: op.workflow_name,
            default_required: true,
            default_gate_mode: true,
          },
          {
            onConflict: 'organization_id,external_system,workflow_name',
          }
        )
      
      // Record violation
      const { recordOperationalViolation } = await import('@/lib/invariants/violations')
      await recordOperationalViolation({
        organizationId: op.organization_id,
        externalSystem: op.external_system,
        workflowName: op.workflow_name,
        violationType: 'adversarial_drift',
        violationReason: 'Policy upgrade did not improve compliance after 14 days',
        escalationLevel: 'blocked',
      })
    }
  }
  
  if (violations.length > 0) {
    await setSystemProtocolMode({
      mode: 'unsafe',
      reason: `Convergence integrity violated: ${violations.length} workflow(s) showing adversarial drift`,
    })
    
    return {
      name: 'convergence_integrity',
      result: 'fail',
      severity: 'critical',
      affected_entities: violations,
      description: `Found ${violations.length} workflow(s) with adversarial drift. Policy upgrades did not improve compliance.`,
      details: {
        violation_count: violations.length,
        threshold_days: 14,
      },
    }
  }
  
  return {
    name: 'convergence_integrity',
    result: 'pass',
    severity: 'info',
    description: 'All policy upgrades resulted in improved compliance',
  }
}
