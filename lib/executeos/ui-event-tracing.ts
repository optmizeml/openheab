/**
 * Event-level tracing: every event has id, kind, created_at, runId/goalId.
 * Production-safe redaction for UI diagnostics (no tokens/emails/passwords).
 */

let eventCounter = 0

export interface TracedEvent {
  id: string
  kind: string
  created_at: string
  runId?: string | null
  goalId?: string | null
  data?: Record<string, unknown>
  message?: string
}

const SECRET_PATTERNS = [
  /token/i,
  /password/i,
  /secret/i,
  /api[_-]?key/i,
  /auth/i,
  /bearer/i,
  /refresh/i,
  /access/i,
  /credential/i,
]

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g

function redactValue(val: unknown): unknown {
  if (val == null) return val
  if (typeof val === 'string') {
    if (EMAIL_PATTERN.test(val)) return '[email redacted]'
    if (val.length > 100 && (SECRET_PATTERNS.some((p) => p.test(val)) || val.includes('eyJ'))) return '[redacted]'
    return val
  }
  if (typeof val === 'object' && !Array.isArray(val)) return redactForDiagnostics(val as Record<string, unknown>)
  if (Array.isArray(val)) return val.map(redactValue)
  return val
}

/**
 * Redact secrets from an object for safe display in UI diagnostics.
 */
export function redactForDiagnostics(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (SECRET_PATTERNS.some((p) => p.test(k))) {
      out[k] = '[redacted]'
      continue
    }
    out[k] = redactValue(v)
  }
  return out
}

/**
 * Normalize an event for the reducer: add id, created_at, runId, goalId if missing.
 */
export function normalizeEvent(
  event: { kind: string; data?: Record<string, unknown>; message?: string },
  runId?: string | null,
  goalId?: string | null
): TracedEvent {
  const id = (event as TracedEvent).id ?? `ev_${++eventCounter}_${Date.now()}`
  const created_at = (event as TracedEvent).created_at ?? new Date().toISOString()
  return {
    id,
    kind: event.kind,
    created_at,
    runId: (event as TracedEvent).runId ?? runId ?? null,
    goalId: (event as TracedEvent).goalId ?? goalId ?? null,
    data: event.data,
    message: event.message,
  }
}
