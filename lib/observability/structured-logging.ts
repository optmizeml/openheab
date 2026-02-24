/**
 * V6 — Structured Logging
 * All execution paths must log structured data (no payload content, no PII)
 */

export interface ExecutionLog {
  subject_hash: string
  action_family: string
  plane: string
  decision: string
  duration_ms: number
  error_code?: string
}

/**
 * Log execution event (structured, no PII)
 */
export function logExecutionEvent(log: ExecutionLog): void {
  // In production, send to structured logging service (e.g., DataDog, CloudWatch)
  // For now, console.log with structured format
  console.log('[EXECUTION_LOG]', JSON.stringify({
    subject_hash: log.subject_hash,
    action_family: log.action_family,
    plane: log.plane,
    decision: log.decision,
    duration_ms: log.duration_ms,
    error_code: log.error_code,
    timestamp: new Date().toISOString(),
  }))
}
