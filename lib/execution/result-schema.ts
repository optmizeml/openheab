/**
 * UNIVERSAL EXECUTION — Result envelope and finalization
 * Shared result schema across connectors, sidecar, runtime_node.
 * PII-safe; bounded lengths; no secrets.
 */

import { redactPayload } from '@/lib/artifacts/redact'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'

export type ExecutionOutcome =
  | 'succeeded'
  | 'failed'
  | 'blocked_needs_reauth'
  | 'blocked_guardian'
  | 'skipped_by_contract'
  | 'manual_login_required'

export interface ExecutionResultEnvelope {
  idempotencyKey: string
  plane: 'connectors' | 'sidecar' | 'runtime_node' | 'none'
  outcome: ExecutionOutcome
  action_key: string
  execution_event_id?: string | null
  receipt_hash?: string | null
  safe_detail: Record<string, unknown>
  occurred_at: string
}

const MAX_STRING_LENGTH = 500
/** UUID or ev- prefixed UUID (execution_event_id) */
const EVENT_ID_RE = /^(?:ev-)?[a-f0-9-]{36}$/i

/** Allow execution_event_id (UUID) and short codes; disallow long numbers, emails, currency. */
export function sanitizeExecutionDetail(detail: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(detail)) {
    const key = String(k).slice(0, 100)
    if (v == null) {
      out[key] = v
      continue
    }
    if (typeof v === 'string') {
      if (key.toLowerCase().includes('event') && EVENT_ID_RE.test(v)) {
        out[key] = v
      } else {
        const redacted = redactPayload(v) as string
        out[key] = (typeof redacted === 'string' ? redacted : String(v)).slice(0, MAX_STRING_LENGTH)
      }
      continue
    }
    if (typeof v === 'number') {
      if (Number.isInteger(v) && v >= 0 && v <= 999_999_999) out[key] = v
      continue
    }
    if (typeof v === 'boolean') {
      out[key] = v
      continue
    }
    if (Array.isArray(v)) {
      out[key] = v.slice(0, 20).map((item) =>
        typeof item === 'object' && item !== null
          ? sanitizeExecutionDetail(item as Record<string, unknown>)
          : item
      )
      continue
    }
    if (typeof v === 'object') {
      out[key] = sanitizeExecutionDetail(redactPayload(v) as Record<string, unknown>)
    }
  }
  return out
}

export function buildResultEnvelope(params: {
  idempotencyKey: string
  plane: ExecutionPlane
  outcome: ExecutionOutcome
  action_key: string
  execution_event_id?: string | null
  receipt_hash?: string | null
  detail?: Record<string, unknown>
}): ExecutionResultEnvelope {
  return {
    idempotencyKey: params.idempotencyKey,
    plane: params.plane === 'none' ? 'none' : params.plane,
    outcome: params.outcome,
    action_key: params.action_key,
    execution_event_id: params.execution_event_id ?? null,
    receipt_hash: params.receipt_hash ?? null,
    safe_detail: sanitizeExecutionDetail(params.detail ?? {}),
    occurred_at: new Date().toISOString(),
  }
}
