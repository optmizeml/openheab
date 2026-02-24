/**
 * V12.3 — Logging Standardization
 * Structured logs only. Never log raw command text, tokens, domain paths, cookies, credentials, payload.
 */

export interface CommandLogContext {
  command_hash?: string
  category?: string
  system?: string
  result_type?: string
  strict_mode_flag?: boolean
  duration_ms?: number
  org_id_hash?: string
}

const ALLOWED_LOG_KEYS = new Set([
  'command_hash',
  'category',
  'system',
  'result_type',
  'strict_mode_flag',
  'duration_ms',
  'org_id_hash',
  'event',
  'ts',
  'reason',
])

function sanitize(ctx: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(ctx)) {
    if (ALLOWED_LOG_KEYS.has(k) && v !== undefined) {
      out[k] = v
    }
  }
  return out
}

/**
 * Log command outcome. Never log raw command text, tokens, payload, credentials.
 */
export function logCommandOutcome(context: CommandLogContext): void {
  try {
    const payload = {
      event: 'command_outcome',
      ts: new Date().toISOString(),
      ...sanitize(context as Record<string, unknown>),
    }
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'test') {
      console.info(JSON.stringify(payload))
    }
  } catch {
    // Ignore
  }
}
