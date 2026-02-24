/**
 * OUTCOME PREDICTION ENGINE
 * 
 * Given OperationalState + decision, return next expected state description.
 * Never speculates — only deterministic rules.
 * All statements <= 140 characters.
 */

import type { OperationalState } from '@/lib/standard/state-primitive'
import type { TrustKernelDecisionCode } from '@/lib/kernel/trust-kernel'

export type DecisionCode = TrustKernelDecisionCode | 'blocked_by_scope' | 'manual_login_required' | 'no_plan' | 'enqueued' | 'queued' | 'retry' | 'needs_reauth'

/**
 * Predict next expected state based on current state and decision.
 * Deterministic only — no speculation.
 */
export function predictOutcome(
  operationalState: OperationalState | null,
  decisionCode: string | null | undefined,
  reasonCode?: string | null
): string {
  const code = reasonCode || decisionCode

  // If blocked, predict no change
  if (!code || code === 'skipped_by_contract' || code === 'blocked_guardian' || code === 'blocked_by_scope' || 
      code === 'blocked_budget' || code === 'blocked_circuit_open' || code === 'blocked_slo_exceeded' || 
      code === 'blocked_safe_mode' || code === 'assumed' || code === 'must_rely' || code === 'irreversible') {
    if (operationalState) {
      return predictFromFinality(operationalState.finality)
    }
    return 'No change expected. Current state will remain.'
  }

  // Manual login required
  if (code === 'manual_login_required' || code === 'tab_context_mismatch') {
    return 'After login completes, the system will continue automatically.'
  }

  // Needs reauth
  if (code === 'needs_reauth') {
    return 'After reconnection, the system will continue automatically.'
  }

  // Queued/enqueued
  if (code === 'enqueued' || code === 'queued') {
    return 'The system will attempt this shortly.'
  }

  // Retry
  if (code === 'retry') {
    return 'The system will retry safely.'
  }

  // ICIN: delayed by coordination
  if (code === 'delayed_by_coordination') {
    return 'The system will retry after the other change settles.'
  }

  // AOR: waiting / observing
  if (code === 'waiting_for_preferred_executor' || code === 'observing_by_design') {
    return 'This will complete once the other system finishes.'
  }

  // No plan
  if (code === 'no_plan') {
    return 'No change needed. Current state matches desired state.'
  }

  // Allowed execution
  if (code === 'allowed_full' || code === 'allowed_non_destructive') {
    if (operationalState) {
      // If current state is soft, predict it will become firm
      if (operationalState.finality === 'soft') {
        return 'This will finalize after both systems record the same outcome.'
      }
      // If already firm or irreversible, predict no change
      if (operationalState.finality === 'firm' || operationalState.finality === 'irreversible') {
        return 'This is recorded and should not change.'
      }
    }
    return 'The system will attempt to update the state.'
  }

  // Unknown decision
  return 'Status will update based on execution result.'
}

/**
 * Predict outcome based on finality level.
 */
function predictFromFinality(finality: string): string {
  if (finality === 'soft') {
    return 'This will finalize after both systems record the same outcome.'
  }

  if (finality === 'firm') {
    return 'This is recorded and should not change.'
  }

  if (finality === 'irreversible') {
    return 'This outcome is permanently finalized.'
  }

  return 'Current state will remain unchanged.'
}
