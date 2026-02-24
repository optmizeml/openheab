/**
 * V12.3 — Fail-Closed Global Guard
 * Stops execution on ambiguous or unsafe states.
 * Never retries blindly. Never exposes stack or reasoning.
 */

export const FAIL_CLOSED_MESSAGE = "I stopped to keep this safe."

export type FailClosedReason =
  | 'template_health_disabled'
  | 'runtime_sandbox_error'
  | 'guardian_rejection'
  | 'route_execution_plan_threw'
  | 'memory_confidence_undefined'
  | 'system_detection_ambiguous'
  | 'domain_context_malformed'

export interface FailClosedResult {
  failClosed: true
  message: string
  reason: FailClosedReason
  logged: boolean
}

/**
 * Check if we should fail closed and return calm response.
 * Caller must stop execution and return message; never retry blindly.
 */
export function shouldFailClosed(reason: FailClosedReason): FailClosedResult {
  return {
    failClosed: true,
    message: FAIL_CLOSED_MESSAGE,
    reason,
    logged: false,
  }
}

/**
 * Log structured error internally (no stack, no reasoning chain).
 */
export function logFailClosed(reason: FailClosedReason, context?: Record<string, unknown>): void {
  const payload = {
    event: 'fail_closed',
    reason,
    ts: new Date().toISOString(),
    ...(context && Object.keys(context).length > 0 ? { context: sanitizeLogContext(context) } : {}),
  }
  try {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'test') {
      console.error('[FailClosed]', JSON.stringify(payload))
    }
  } catch {
    // Ignore logging failures
  }
}

function sanitizeLogContext(ctx: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const allowed = ['category', 'system', 'org_id_hash', 'result_type', 'duration_ms']
  for (const k of Object.keys(ctx)) {
    if (allowed.includes(k) && ctx[k] !== undefined) {
      out[k] = ctx[k]
    }
  }
  return out
}

/**
 * Wrap routeExecutionPlan call; on throw, fail closed and log.
 */
export async function withFailClosed<T>(
  fn: () => Promise<T>,
  onThrow: (reason: FailClosedReason) => void
): Promise<{ ok: true; value: T } | { ok: false; message: string }> {
  try {
    const value = await fn()
    return { ok: true, value }
  } catch {
    logFailClosed('route_execution_plan_threw')
    onThrow('route_execution_plan_threw')
    return { ok: false, message: FAIL_CLOSED_MESSAGE }
  }
}
