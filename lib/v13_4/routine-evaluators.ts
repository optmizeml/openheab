/**
 * V13.4 — Deterministic routine evaluators.
 * Use only existing state counters. No raw inbox/ticket/repo content.
 */

export type RoutineEvaluatorResult =
  | { action_needed: false; reason_code: string }
  | { action_needed: true; action_family: string; summary: string; reason_code: string }

export interface InboxState {
  unread_primary?: number
  repeated_sender_unread_24h?: number
}

export interface BillingState {
  invoice_paid_access_granted?: boolean
  mismatch_detected?: boolean
}

export interface TicketState {
  open_tickets_over_48h?: number
}

export interface DevState {
  failing_tests?: boolean
  deploy_failed?: boolean
}

export function evaluateInboxClean(state: InboxState | null): RoutineEvaluatorResult {
  if (!state || typeof state !== 'object') {
    return { action_needed: false, reason_code: 'no_state' }
  }
  const unread = state.unread_primary ?? 0
  const repeated = state.repeated_sender_unread_24h ?? 0
  if (unread > 50 || repeated > 10) {
    return {
      action_needed: true,
      action_family: 'inbox_clean',
      summary: 'Inbox needs attention',
      reason_code: unread > 50 ? 'unread_high' : 'repeated_sender',
    }
  }
  return { action_needed: false, reason_code: 'no_action' }
}

export function evaluateBillingAlignment(state: BillingState | null): RoutineEvaluatorResult {
  if (!state || typeof state !== 'object') {
    return { action_needed: false, reason_code: 'no_state' }
  }
  if (state.mismatch_detected === true || state.invoice_paid_access_granted === false) {
    return {
      action_needed: true,
      action_family: 'billing_access',
      summary: 'Fix billing access mismatch',
      reason_code: 'billing_mismatch',
    }
  }
  return { action_needed: false, reason_code: 'no_action' }
}

export function evaluateTicketClosure(state: TicketState | null): RoutineEvaluatorResult {
  if (!state || typeof state !== 'object') {
    return { action_needed: false, reason_code: 'no_state' }
  }
  const open = state.open_tickets_over_48h ?? 0
  if (open > 5) {
    return {
      action_needed: true,
      action_family: 'ticket_closure',
      summary: 'Close stale tickets',
      reason_code: 'stale_tickets',
    }
  }
  return { action_needed: false, reason_code: 'no_action' }
}

export function evaluateDevCheck(state: DevState | null): RoutineEvaluatorResult {
  if (!state || typeof state !== 'object') {
    return { action_needed: false, reason_code: 'no_state' }
  }
  if (state.failing_tests === true || state.deploy_failed === true) {
    return {
      action_needed: true,
      action_family: 'dev_check',
      summary: 'Fix failing tests or deployment',
      reason_code: state.failing_tests ? 'failing_tests' : 'deploy_failed',
    }
  }
  return { action_needed: false, reason_code: 'no_action' }
}

export function evaluateRoutine(
  routineType: string,
  state: Record<string, unknown> | null
): RoutineEvaluatorResult {
  switch (routineType) {
    case 'inbox_clean':
      return evaluateInboxClean(state as InboxState | null)
    case 'billing_alignment':
      return evaluateBillingAlignment(state as BillingState | null)
    case 'ticket_closure':
      return evaluateTicketClosure(state as TicketState | null)
    case 'dev_check':
      return evaluateDevCheck(state as DevState | null)
    default:
      return { action_needed: false, reason_code: 'no_state' }
  }
}
