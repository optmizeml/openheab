/**
 * Structured run observability (RUN_CREATED, RUN_ATTACHED, STRATEGY_SWITCH, HEARTBEAT, TERMINAL_STATE).
 */

import type { TerminalState } from './reliability-terminal'

export type RunObservabilityEvent =
  | 'RUN_CREATED'
  | 'RUN_ATTACHED'
  | 'STRATEGY_SWITCH'
  | 'HEARTBEAT'
  | 'TERMINAL_STATE'
  | 'RUN_REJECTED_DUPLICATE'
  | 'RUN_RESUMED_NEW_INSTANCE'
  | 'TERMINAL_SET'
  | 'FATAL_INVARIANT'
  | 'STRATEGY_STARTED'
  | 'STEP_STALLED'
  | 'RUN_TIMEOUT_ESCALATION'
  | 'LEADER_DEMOTED'
  | 'LEASE_ACQUIRED'
  | 'LEASE_RENEWED'
  | 'LEASE_DENIED'
  | 'WATCHDOG_TAKEOVER'

export interface RunObservabilityPayload {
  goalId: string
  runId: string
  timestamp: string
  strategy?: string
  terminal?: TerminalState
  elapsed_ms?: number
  from?: string
  to?: string
  reason?: string
  [key: string]: unknown
}

export function logRunObservability(
  event: RunObservabilityEvent,
  payload: RunObservabilityPayload
): void {
  const line = JSON.stringify({
    event,
    ...payload,
    timestamp: payload.timestamp || new Date().toISOString(),
  })
  if (process.env.NODE_ENV !== 'test') {
    console.info(`[RUN_OBSERVABILITY] ${line}`)
  }
}
