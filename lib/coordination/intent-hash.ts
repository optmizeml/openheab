/**
 * ICIN — Unified Subject Hash + Canonical Intent Hash
 * No raw subject identifiers in public intent payloads; only subject_hash.
 */

import { createHash } from 'crypto'

/** subjectHash(subjectType, subjectFingerprint) = sha256(subjectType + '|' + subjectFingerprint) */
export function subjectHash(subjectType: string, subjectFingerprint: string): string {
  return createHash('sha256').update(`${subjectType}|${subjectFingerprint}`).digest('hex')
}

/** Stable JSON stringify for desired_state hashing */
function stableJson(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return ''
  if (typeof value !== 'object') return String(value)
  const keys = Object.keys(value as object).sort()
  const parts = keys.map((k) => `${k}:${stableJson((value as Record<string, unknown>)[k])}`)
  return `{${parts.join(',')}}`
}

export const INTENT_TYPE_ALLOWLIST = [
  'update_state',
  'repair_drift',
  'publish_proof',
  'close_ticket',
  'comment',
  'note',
  'message',
  'attach_reference',
] as const

export type IntentType = (typeof INTENT_TYPE_ALLOWLIST)[number]

/**
 * windowStartMinute = floor(now/60s) for dedupe
 */
export function windowStartMinute(now: Date): number {
  return Math.floor(now.getTime() / 60000)
}

/**
 * canonicalIntentHash({
 *   subjectHash,
 *   intentType,
 *   actionKey,
 *   desiredStateHash,
 *   windowStartMinute,
 * }) => sha256(joined)
 */
export function canonicalIntentHash(params: {
  subjectHash: string
  intentType: string
  actionKey: string
  desiredStateHash: string
  windowStartMinute: number
}): string {
  const joined = [
    params.subjectHash,
    params.intentType,
    params.actionKey,
    params.desiredStateHash,
    String(params.windowStartMinute),
  ].join('|')
  return createHash('sha256').update(joined).digest('hex')
}

/**
 * Hash desired state for canonical intent (stable JSON, then sha256).
 */
export function desiredStateHash(desiredState: unknown): string {
  const json = stableJson(desiredState ?? '')
  return createHash('sha256').update(json).digest('hex')
}
