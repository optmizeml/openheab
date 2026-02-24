/**
 * MDCE — Progress Evaluator
 * Deterministic: given session, state, attention level, and gate checks, returns decision.
 */

import type { DelegatedCompletionSessionRow, ProgressDecision, DelegationGateChecks } from './types'
import type { OperationalState } from '@/lib/standard/state-primitive'
import type { AttentionLevel } from '@/lib/attention/attention-level'
import { nextCheckAt } from './backoff'

/**
 * Evaluate delegated progress. Returns decision and optionally next_check_at for check_later.
 */
export function evaluateDelegatedProgress(
  session: DelegatedCompletionSessionRow,
  operationalState: OperationalState | null,
  attentionLevel: AttentionLevel,
  gateChecks: DelegationGateChecks
): { decision: ProgressDecision; nextCheckAt?: Date; reasonCode?: string } {
  const now = new Date()

  // Expired: session past max lifetime
  const created = new Date(session.created_at)
  const maxLifetimeMs = session.max_lifetime_hours * 60 * 60 * 1000
  if (now.getTime() - created.getTime() > maxLifetimeMs) {
    return { decision: 'block_permanently', reasonCode: 'session_expired' }
  }

  // observe → no delegated execution
  if (attentionLevel === 'observe') {
    return { decision: 'no_action', reasonCode: 'attention_observe' }
  }

  // No state → check_later (wait for state to appear)
  if (!operationalState) {
    const cycleIndex = session.last_progress_at ? 0 : 0
    const last = session.last_progress_at ? new Date(session.last_progress_at) : new Date(session.next_check_at)
    return {
      decision: 'check_later',
      nextCheckAt: nextCheckAt(last, cycleIndex),
      reasonCode: 'no_state',
    }
  }

  // Contract: assumed / must_rely / irreversible → never execute; finalize or block
  if (operationalState.assumed === true) {
    return { decision: 'block_permanently', reasonCode: 'assumed' }
  }
  if (operationalState.reliance === 'must_rely') {
    return {
      decision: 'check_later',
      nextCheckAt: nextCheckAt(new Date(session.next_check_at), 0),
      reasonCode: 'waiting_external_confirmation',
    }
  }
  if (operationalState.finality === 'irreversible') {
    return { decision: 'finalize', reasonCode: 'canonical_irreversible' }
  }

  // Canonical firm with proof → treat as completed
  if (operationalState.canonical && operationalState.finality === 'firm' && operationalState.proof?.execution_event_id) {
    return { decision: 'finalize', reasonCode: 'canonical_firm' }
  }

  // assist → delegated checks only (no execute)
  if (attentionLevel === 'assist') {
    const last = session.last_progress_at ? new Date(session.last_progress_at) : new Date(session.next_check_at)
    return {
      decision: 'check_later',
      nextCheckAt: nextCheckAt(last, 0),
      reasonCode: 'attention_assist_checks_only',
    }
  }

  // Gates must all pass for execute_next_step
  if (
    !gateChecks.contractOk ||
    !gateChecks.guardianOk ||
    !gateChecks.safeModeAllows ||
    !gateChecks.scopesAllow ||
    !gateChecks.budgetAllows ||
    !gateChecks.sloAllows ||
    !gateChecks.circuitBreakerClosed ||
    !gateChecks.killSwitchOk
  ) {
    // Pause (temporary) vs block (permanent)
    if (!gateChecks.contractOk || !gateChecks.scopesAllow) {
      return { decision: 'block_permanently', reasonCode: 'gate_violation' }
    }
    const last = session.last_progress_at ? new Date(session.last_progress_at) : new Date(session.next_check_at)
    return {
      decision: 'check_later',
      nextCheckAt: nextCheckAt(last, 0),
      reasonCode: 'gates_temporarily_block',
    }
  }

  // rely → delegated non-destructive only (handled in continuation-planner)
  // delegate → full delegated execution allowed
  if (attentionLevel === 'rely' || attentionLevel === 'delegate') {
    return { decision: 'execute_next_step', reasonCode: 'gates_ok' }
  }

  return {
    decision: 'check_later',
    nextCheckAt: nextCheckAt(new Date(session.next_check_at), 0),
    reasonCode: 'attention_insufficient',
  }
}
