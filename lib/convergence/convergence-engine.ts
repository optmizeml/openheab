/**
 * ECOSYSTEM CONVERGENCE LAYER — Convergence Policy Engine
 * Computes deterministic convergence policy based on measurable behavior.
 */

import type { ConvergencePolicy, ConvergenceMetrics, AuthorityStage, ExecutionMode, SystemMode } from './types'

/**
 * Compute convergence policy from metrics.
 * Deterministic function - same inputs always produce same output.
 */
export function computeConvergencePolicy(input: {
  organizationId: string
  externalSystem: string
  workflowName: string
  metrics: ConvergenceMetrics
}): ConvergencePolicy {
  const { metrics } = input
  const reasonCodes: string[] = []
  let required = metrics.current_workflow_requirement_state.required
  let gateMode = metrics.current_workflow_requirement_state.gateMode
  let authorityStage: AuthorityStage = metrics.current_workflow_requirement_state.authority_stage
  let executionMode: ExecutionMode = metrics.current_workflow_requirement_state.execution_mode
  let systemModeTarget: SystemMode = metrics.system_mode_preference
  
  const penalties = {
    fastPathDisabled: false,
    verificationClassIncrease: 0,
    settlementDelayBias: 0,
  }
  
  // RULE 1: Counterfactual execution when must_rely
  if (metrics.counterfactual_execution_count > 0) {
    required = true
    gateMode = true
    authorityStage = authorityStage === 'advisory' ? 'blocking' : authorityStage
    penalties.fastPathDisabled = true
    reasonCodes.push('COUNTERFACTUAL_EXECUTION')
  }
  
  // RULE 2: Bypassed ExecutionOS for delegated workflow
  if (metrics.bypassed_executionos_count > 0) {
    required = true
    gateMode = true
    if (metrics.bypassed_executionos_count >= 5) {
      executionMode = 'native_required'
      reasonCodes.push('BYPASSED_EXECUTIONOS_FREQUENT')
    } else {
      executionMode = executionMode === 'assist' ? 'enforce' : executionMode
      reasonCodes.push('BYPASSED_EXECUTIONOS')
    }
  }
  
  // RULE 3: Low compliance + must_rely volume
  if (metrics.compliance_rate < 0.8 && metrics.must_rely_events_30d >= 5) {
    executionMode = 'native_required'
    reasonCodes.push('LOW_COMPLIANCE_HIGH_RELIANCE')
  }
  
  // RULE 4: Delivery failures - do NOT escalate, mark degraded
  if (metrics.delivery_failure_rate > 0.1) {
    // Don't upgrade enforcement, but mark as degraded
    reasonCodes.push('DELIVERY_DEGRADED')
    // Reduce penalties instead of increasing
    penalties.settlementDelayBias = Math.max(0, penalties.settlementDelayBias - 1)
  }
  
  // RULE 5: Adversarial participation class
  if (metrics.participation_class === 'adversarial') {
    penalties.verificationClassIncrease = 1
    penalties.settlementDelayBias = Math.max(penalties.settlementDelayBias, 24) // Keep firm 24h longer
    reasonCodes.push('ADVERSARIAL_PARTICIPATION')
  }
  
  // RULE 6: High contradictions
  if (metrics.contradictions_30d > 10) {
    gateMode = true
    authorityStage = authorityStage === 'advisory' ? 'blocking' : authorityStage
    reasonCodes.push('HIGH_CONTRADICTIONS')
  }
  
  // RULE 7: High divergence count
  if (metrics.divergence_count > 5) {
    gateMode = true
    reasonCodes.push('HIGH_DIVERGENCE')
  }
  
  // RULE 8: Preparation divergences (safe_to_prepare wrong)
  if (metrics.preparation_divergences > 0) {
    penalties.fastPathDisabled = true
    reasonCodes.push('PREPARATION_DIVERGENCE')
  }
  
  // RULE 9: Passive mode recommendation
  if (metrics.system_mode_preference === 'passive' && metrics.compliance_rate > 0.95) {
    systemModeTarget = 'passive'
    reasonCodes.push('PASSIVE_MODE_RECOMMENDED')
  }
  
  // RULE 10: Native mode upgrade path
  if (metrics.compliance_rate > 0.98 && metrics.contradictions_30d === 0 && metrics.divergence_count === 0) {
    if (authorityStage === 'blocking') {
      authorityStage = 'native'
      reasonCodes.push('HIGH_COMPLIANCE_NATIVE_UPGRADE')
    }
    if (executionMode === 'enforce') {
      executionMode = 'native_required'
      reasonCodes.push('HIGH_COMPLIANCE_NATIVE_EXECUTION')
    }
  }
  
  // RULE 11: Unverified participation class
  if (metrics.participation_class === 'unverified') {
    penalties.verificationClassIncrease = 1
    penalties.settlementDelayBias = Math.max(penalties.settlementDelayBias, 12) // Keep firm 12h longer
    reasonCodes.push('UNVERIFIED_PARTICIPATION')
  }
  
  // Calculate review date (14 days for penalties, 30 days for upgrades)
  const effectiveAt = new Date().toISOString()
  const reviewAt = penalties.fastPathDisabled
    ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString()
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  
  return {
    required,
    gateMode,
    authorityStage,
    executionMode,
    systemModeTarget,
    penalties,
    reasonCodes,
    effectiveAt,
    reviewAt,
  }
}
