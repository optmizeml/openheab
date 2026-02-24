/**
 * INTERRUPTION CONDITIONS
 * 
 * Defines what constitutes an interruption that must surface even in delegate mode.
 * Only these may surface when attention level is delegate.
 */

export interface FeedEvent {
  status: string
  sourceType: string
  humanSummary: string
  machineState?: Record<string, unknown> | null
  reasonCode?: string | null
}

/**
 * Check if event is an interruption (user action required, conflict, safety pause, external disagreement).
 */
export function isInterruption(event: FeedEvent): boolean {
  // User action required
  if (
    event.reasonCode === 'manual_login_required' ||
    event.reasonCode === 'tab_context_mismatch' ||
    event.reasonCode === 'needs_reauth' ||
    event.reasonCode === 'blocked_by_scope' ||
    event.reasonCode === 'missing_scope_binding'
  ) {
    return true
  }

  // Conflict detected
  if (
    event.status === 'blocked' ||
    event.humanSummary.toLowerCase().includes('conflict') ||
    event.machineState?.conflict === true ||
    event.reasonCode === 'conflict'
  ) {
    return true
  }

  // Safety pause
  if (
    event.reasonCode === 'blocked_guardian' ||
    event.reasonCode === 'EXECUTION_DISABLED' ||
    event.reasonCode === 'GLOBAL_DISABLED' ||
    event.reasonCode === 'ORG_DISABLED' ||
    event.reasonCode === 'blocked_safe_mode'
  ) {
    return true
  }

  // External disagreement (settlement conflicts, reference mismatches)
  if (
    event.sourceType === 'settlement' &&
    (event.status === 'blocked' || event.status === 'failed')
  ) {
    return true
  }

  // Pending events that require user confirmation
  if (event.status === 'pending' && event.machineState?.requiresConfirmation === true) {
    return true
  }

  return false
}

/**
 * Get interruption type for categorization.
 */
export type InterruptionType =
  | 'user_action_required'
  | 'conflict_detected'
  | 'safety_pause'
  | 'external_disagreement'
  | null

export function getInterruptionType(event: FeedEvent): InterruptionType {
  // User action required (highest priority)
  if (
    event.reasonCode === 'manual_login_required' ||
    event.reasonCode === 'tab_context_mismatch' ||
    event.reasonCode === 'needs_reauth' ||
    event.reasonCode === 'blocked_by_scope' ||
    event.reasonCode === 'missing_scope_binding'
  ) {
    return 'user_action_required'
  }

  // Safety pause (check before generic blocked)
  if (
    event.reasonCode === 'blocked_guardian' ||
    event.reasonCode === 'EXECUTION_DISABLED' ||
    event.reasonCode === 'GLOBAL_DISABLED' ||
    event.reasonCode === 'ORG_DISABLED' ||
    event.reasonCode === 'blocked_safe_mode'
  ) {
    return 'safety_pause'
  }

  // External disagreement (settlement conflicts)
  if (
    event.sourceType === 'settlement' &&
    (event.status === 'blocked' || event.status === 'failed')
  ) {
    return 'external_disagreement'
  }

  // Conflict detected (generic blocked or conflict indicators)
  if (
    event.humanSummary.toLowerCase().includes('conflict') ||
    event.machineState?.conflict === true ||
    event.reasonCode === 'conflict'
  ) {
    return 'conflict_detected'
  }

  return null
}
