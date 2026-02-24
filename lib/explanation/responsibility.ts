/**
 * RESPONSIBILITY ATTRIBUTION
 * 
 * Determines who is responsible for the current state or required action.
 * Returns: user | external_system | executionos
 */

import type { OperationalState } from '@/lib/standard/state-primitive'

export type Responsibility = 'user' | 'external_system' | 'executionos' | 'shared_agreement'

/**
 * Determine responsibility based on decision code, reason code, and operational state.
 */
export function determineResponsibility(
  decisionCode: string | null | undefined,
  reasonCode?: string | null,
  operationalState?: OperationalState | null,
  manualLoginRequired?: boolean
): Responsibility {
  const code = reasonCode || decisionCode

  // Manual login required -> user
  if (manualLoginRequired || code === 'manual_login_required' || code === 'tab_context_mismatch') {
    return 'user'
  }

  // Waiting for confirmation -> external_system
  if (code === 'must_rely' || (operationalState?.reliance === 'must_rely')) {
    return 'external_system'
  }

  // Queued execution -> executionos
  if (code === 'enqueued' || code === 'queued' || code === 'retry') {
    return 'executionos'
  }

  // Assumed state -> external_system (external system asserted it) before finalized
  if (code === 'assumed' || operationalState?.assumed === true) {
    return 'external_system'
  }

  // Finalized states -> shared agreement
  if (operationalState) {
    if (operationalState.finality === 'firm' || operationalState.finality === 'irreversible') {
      if (operationalState.canonical && operationalState.proof?.execution_event_id) {
        return 'shared_agreement'
      }
    }
  }

  // Blocked by scope -> user (user must grant permission)
  if (code === 'blocked_by_scope' || code === 'missing_scope_binding') {
    return 'user'
  }

  // Blocked by guardian/kill switch -> executionos (system safety)
  if (code === 'blocked_guardian' || code === 'EXECUTION_DISABLED' || code === 'GLOBAL_DISABLED' || code === 'ORG_DISABLED') {
    return 'executionos'
  }

  // Needs reauth -> user (user must reconnect)
  if (code === 'needs_reauth') {
    return 'user'
  }

  // Allowed execution -> executionos
  if (code === 'allowed_full' || code === 'allowed_non_destructive') {
    return 'executionos'
  }

  // No plan -> shared_agreement (systems agree no change needed)
  if (code === 'no_plan') {
    return 'shared_agreement'
  }

  // ICIN: delayed by coordination -> shared_agreement
  if (code === 'delayed_by_coordination') {
    return 'shared_agreement'
  }

  // AOR: waiting / observing -> shared_agreement
  if (code === 'waiting_for_preferred_executor' || code === 'observing_by_design') {
    return 'shared_agreement'
  }

  // Default: executionos (system is managing the state)
  return 'executionos'
}
