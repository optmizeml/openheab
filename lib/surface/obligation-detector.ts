/**
 * ExecutionOS v3.5 — Cross-system obligation detection. Deterministic. No ML. No PII.
 */

export const TICKET_OPEN_THRESHOLD_HOURS = 24
export const ACCESS_GRANT_DELAY_MINUTES = 30
export const STALE_STATE_HOURS = 12

export interface ObligationSignals {
  /** invoice_paid without access_granted after X minutes */
  invoice_paid_no_access?: boolean
  /** ticket open > 24h */
  ticket_open_stale?: boolean
  /** deployment failed and no retry */
  deployment_failed_no_retry?: boolean
  /** high-value event without follow-up */
  high_value_no_followup?: boolean
  /** unresolved count above threshold */
  unresolved_above_threshold?: boolean
  /** drift detected */
  drift_detected?: boolean
  /** state snapshot older than STALE_STATE_HOURS */
  stale_state?: boolean
}

/**
 * Compute anomaly score from obligation signals. Deterministic. Each signal +1, max capped by caller.
 */
export function computeAnomalyScore(signals: ObligationSignals): number {
  let score = 0
  if (signals.invoice_paid_no_access) score += 1
  if (signals.ticket_open_stale) score += 1
  if (signals.deployment_failed_no_retry) score += 1
  if (signals.high_value_no_followup) score += 1
  if (signals.unresolved_above_threshold) score += 1
  if (signals.drift_detected) score += 1
  if (signals.stale_state) score += 1
  return score
}

/**
 * Build obligation signals from minimal state snapshot (counts, statuses, timestamps).
 * Caller provides already-fetched data; no DB here.
 */
export function buildObligationSignals(snapshot: {
  invoice_paid_at?: string | null
  access_granted_at?: string | null
  ticket_open_hours?: number | null
  deployment_failed?: boolean
  deployment_retry_at?: string | null
  high_value_at?: string | null
  followup_at?: string | null
  unresolved_count?: number
  unresolved_threshold?: number
  drift_detected?: boolean
  last_state_at?: string | null
}): ObligationSignals {
  const signals: ObligationSignals = {}
  const nowMs = Date.now()

  if (snapshot.invoice_paid_at && !snapshot.access_granted_at) {
    const paid = new Date(snapshot.invoice_paid_at).getTime()
    const delayMs = ACCESS_GRANT_DELAY_MINUTES * 60 * 1000
    if (nowMs - paid > delayMs) signals.invoice_paid_no_access = true
  }

  if (typeof snapshot.ticket_open_hours === 'number' && snapshot.ticket_open_hours >= TICKET_OPEN_THRESHOLD_HOURS) {
    signals.ticket_open_stale = true
  }

  if (snapshot.deployment_failed && !snapshot.deployment_retry_at) {
    signals.deployment_failed_no_retry = true
  }

  if (snapshot.high_value_at && !snapshot.followup_at) {
    const event = new Date(snapshot.high_value_at).getTime()
    const delayMs = 60 * 60 * 1000 // 1h
    if (nowMs - event > delayMs) signals.high_value_no_followup = true
  }

  const threshold = snapshot.unresolved_threshold ?? 5
  if (typeof snapshot.unresolved_count === 'number' && snapshot.unresolved_count > threshold) {
    signals.unresolved_above_threshold = true
  }

  if (snapshot.drift_detected) signals.drift_detected = true

  if (snapshot.last_state_at) {
    const stateAt = new Date(snapshot.last_state_at).getTime()
    const staleMs = STALE_STATE_HOURS * 60 * 60 * 1000
    if (nowMs - stateAt > staleMs) signals.stale_state = true
  }

  return signals
}
