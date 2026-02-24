/**
 * REASON TRANSLATION ENGINE
 * 
 * Maps internal decision codes to human statements.
 * Avoids technical language, AI terms, and must be deterministic.
 * All statements <= 140 characters.
 */

import type { TrustKernelDecisionCode } from '@/lib/kernel/trust-kernel'

export type ReasonCode =
  | TrustKernelDecisionCode
  | 'blocked_by_scope'
  | 'manual_login_required'
  | 'no_plan'
  | 'enqueued'
  | 'queued'
  | 'retry'
  | 'needs_reauth'
  | 'tab_context_mismatch'
  | 'missing_scope_binding'
  | 'safe_mode_blocked'
  | 'extension_upgrade_required'
  | 'runtime_upgrade_required'
  | 'no_state'
  | 'no_sidecar_plane'
  | 'skill_missing_bindings'
  | 'assumed'
  | 'must_rely'
  | 'irreversible'
  | 'guardian_halted'
  | 'guardian_unsafe'
  | 'EXECUTION_DISABLED'
  | 'GLOBAL_DISABLED'
  | 'ORG_DISABLED'
  | 'budget_exceeded'

const MAX_STATEMENT_LEN = 140

function trimToMax(s: string): string {
  if (s.length <= MAX_STATEMENT_LEN) return s
  return s.slice(0, MAX_STATEMENT_LEN - 3) + '...'
}

/**
 * Translate reason code to human statement.
 * Deterministic, no AI terms, <= 140 characters.
 */
export function translateReason(
  decisionCode: string | null | undefined,
  reasonCode?: string | null
): string {
  // Use reasonCode if available for more specific context
  const code = reasonCode || decisionCode

  if (!code) {
    return trimToMax('Status unknown. Check system state.')
  }

  // Contract violations
  if (code === 'skipped_by_contract' || code === 'assumed') {
    return 'This outcome cannot be changed because it has already been finalized.'
  }

  if (code === 'must_rely') {
    return 'This outcome cannot be changed because it requires external confirmation.'
  }

  if (code === 'irreversible') {
    return 'This outcome is permanently finalized and cannot be changed.'
  }

  // Guardian blocks
  if (code === 'blocked_guardian' || code === 'guardian_halted' || code === 'EXECUTION_DISABLED' || code === 'GLOBAL_DISABLED' || code === 'ORG_DISABLED') {
    return 'Execution is paused because system safety checks detected risk.'
  }

  if (code === 'guardian_unsafe') {
    return 'Execution is paused because system safety checks detected risk.'
  }

  // Scope blocks
  if (code === 'blocked_by_scope' || code === 'missing_scope_binding') {
    return 'This system does not yet have permission to perform this change.'
  }

  // Manual actions
  if (code === 'manual_login_required' || code === 'tab_context_mismatch') {
    return 'A login is required before the system can continue.'
  }

  // Budget blocks
  if (code === 'blocked_budget' || code === 'budget_exceeded') {
    return 'Execution paused to prevent excessive system activity.'
  }

  // Circuit breaker
  if (code === 'blocked_circuit_open') {
    return 'This connection is temporarily paused due to repeated failures.'
  }

  // Safe mode
  if (code === 'blocked_safe_mode' || code === 'safe_mode_blocked') {
    return 'This action is blocked in safe mode. Enable full execution in settings.'
  }

  // SLO exceeded
  if (code === 'blocked_slo_exceeded') {
    return 'Execution paused due to error rate limits.'
  }

  // Non-destructive only
  if (code === 'allowed_non_destructive') {
    return 'Only safe actions are allowed. System is operating in limited mode.'
  }

  // Allowed
  if (code === 'allowed_full') {
    return 'Execution allowed. System will proceed.'
  }

  // Reauth
  if (code === 'needs_reauth') {
    return 'Reconnect the system to continue automatically.'
  }

  // Queued states
  if (code === 'enqueued' || code === 'queued') {
    return 'The system will attempt this shortly.'
  }

  if (code === 'retry') {
    return 'The system will retry safely.'
  }

  // ICIN: delayed by coordination
  if (code === 'delayed_by_coordination') {
    return trimToMax('Waiting because another system is making a related change. This prevents conflicting outcomes.')
  }

  // AOR: waiting for preferred executor
  if (code === 'waiting_for_preferred_executor') {
    return trimToMax('Another system usually performs this step. This system will record the result.')
  }

  // AOR: observing by design
  if (code === 'observing_by_design') {
    return trimToMax('This system is only recording the outcome.')
  }

  // No plan
  if (code === 'no_plan') {
    return 'No action needed. Current state matches desired state.'
  }

  // Upgrade required
  if (code === 'extension_upgrade_required') {
    return 'Extension update required. Update the extension to continue.'
  }

  if (code === 'runtime_upgrade_required') {
    return 'Runtime update required. Update the runtime to continue.'
  }

  // Other states
  if (code === 'no_state') {
    return 'No state found. Bind a subject to begin.'
  }

  if (code === 'no_sidecar_plane') {
    return 'Sidecar execution not available. Check connection status.'
  }

  if (code === 'skill_missing_bindings') {
    return 'Required information is missing. Provide subject details to continue.'
  }

  // Fallback
  return trimToMax(`Status: ${code}. Check system configuration.`)
}

/**
 * Get both reason code and statement.
 */
export function getReasonExplanation(
  decisionCode: string | null | undefined,
  reasonCode?: string | null
): { reason_code: string | null; reason_statement: string } {
  const code = reasonCode || decisionCode || null
  return {
    reason_code: code,
    reason_statement: translateReason(decisionCode, reasonCode),
  }
}

/** Feed status to reason code for event enrichment. */
export type FeedStatus = 'info' | 'pending' | 'executed' | 'skipped' | 'blocked' | 'failed'

export function feedStatusToReasonCode(status: FeedStatus): string | null {
  switch (status) {
    case 'executed':
      return 'enqueued' // completed
    case 'pending':
      return 'queued'
    case 'blocked':
      return 'blocked_guardian'
    case 'skipped':
      return 'skipped_by_contract'
    case 'failed':
      return 'retry'
    case 'info':
    default:
      return null
  }
}
