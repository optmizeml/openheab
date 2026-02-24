/**
 * COUNTERPARTY ADOPTION LAYER — Delivery queue
 * All outbound calls (ELIL subscriptions, webhooks, BTN broadcasts) use same queue.
 * Signed payloads, idempotency key, exponential backoff, dead-letter after N attempts.
 */

import { createClient } from '@/lib/supabase/server'
import { createHmac, createHash } from 'crypto'

const MAX_ATTEMPTS = 5
const BASE_DELAY_MS = 1000
const CAP_MS = 30 * 60 * 1000

export type DestinationType = 'webhook' | 'elil_subscription' | 'btn_broadcast'

export interface EnqueueDeliveryInput {
  organizationId?: string
  destinationType: DestinationType
  destinationUrl: string
  payload: Record<string, unknown>
  idempotencyKey: string
  secret?: string
}

export function backoffMs(attempt: number): number {
  const delay = BASE_DELAY_MS * Math.pow(2, attempt)
  return Math.min(delay, CAP_MS)
}

/** Payload type for outbound enforcement/authority signals */
export type DeliveryPayloadType =
  | 'authority.subscription'
  | 'bilateral.confirmation'
  | 'enforcement.violation'
  | 'enforcement.remediation'
  | 'attestation.issued'
  | 'execution.authorization_revoked'

/** Standard wrapper for delivery payloads (replay-safe, minimal PII). */
export function buildDeliveryPayload(
  type: DeliveryPayloadType,
  organizationId: string | null,
  subject: { type: string; fingerprint: string },
  data: Record<string, unknown>
): { type: DeliveryPayloadType; organizationId: string | null; subject: typeof subject; data: Record<string, unknown>; occurredAt: string } {
  const occurredAt = new Date().toISOString()
  return {
    type,
    organizationId,
    subject: { type: subject.type, fingerprint: subject.fingerprint },
    data,
    occurredAt,
  }
}

/** Idempotency key: type:orgId:subjectType:subjectFingerprint:eventHash (eventHash = sha256 of stable JSON of data+day). */
export function deliveryIdempotencyKey(
  type: DeliveryPayloadType,
  organizationId: string | null,
  subjectType: string,
  subjectFingerprint: string,
  data: Record<string, unknown>,
  occurredAt: string
): string {
  const day = occurredAt.slice(0, 10)
  const stable = JSON.stringify({ ...data, _day: day })
  const eventHash = createHash('sha256').update(stable).digest('hex').slice(0, 16)
  return `${type}:${organizationId ?? ''}:${subjectType}:${subjectFingerprint}:${eventHash}`
}

/**
 * Sign payload: HMAC-SHA256(timestamp.nonce.body), add headers to payload metadata.
 */
export function signPayload(
  payload: Record<string, unknown>,
  secret: string
): { payload: Record<string, unknown>; timestamp: number; nonce: string; signature: string } {
  const timestamp = Date.now()
  const nonce = `n-${timestamp}-${Math.random().toString(36).slice(2)}`
  const body = JSON.stringify(payload)
  const toSign = `${timestamp}.${nonce}.${body}`
  const signature = createHmac('sha256', secret).update(toSign).digest('hex')
  return {
    payload: { ...payload, _eo_ts: timestamp, _eo_nonce: nonce, _eo_sig: signature },
    timestamp,
    nonce,
    signature,
  }
}

/**
 * Enqueue delivery. If idempotency key exists and status=sent, skip. Otherwise upsert pending.
 */
export async function enqueueDelivery(input: EnqueueDeliveryInput): Promise<string> {
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('deliveries')
    .select('id, status')
    .eq('idempotency_key', input.idempotencyKey)
    .single()

  if (existing && ((existing as any).status === 'sent' || (existing as any).status === 'completed')) {
    return (existing as any).id
  }

  const payload = input.secret
    ? signPayload(input.payload, input.secret).payload
    : { ...input.payload, _eo_ts: Date.now(), _eo_nonce: `n-${Date.now()}` }

  const { data: row, error } = await supabase
    .from('deliveries')
    .upsert(
      {
        organization_id: input.organizationId ?? null,
        destination_type: input.destinationType,
        destination_url: input.destinationUrl,
        payload_json: payload,
        idempotency_key: input.idempotencyKey,
        status: 'pending',
        attempts: 0,
        max_attempts: MAX_ATTEMPTS,
        next_retry_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'idempotency_key' }
    )
    .select('id')
    .single()

  if (error) throw error
  return (row as any).id
}

/**
 * Get next batch of deliveries to send (pending, due for retry).
 */
export async function getPendingDeliveries(limit: number = 50): Promise<
  Array<{
    id: string
    destinationUrl: string
    payload: Record<string, unknown>
    attempts: number
    maxAttempts: number
  }>
> {
  const supabase = await createClient()
  const now = new Date().toISOString()
  const { data } = await supabase
    .from('deliveries')
    .select('id, destination_url, payload_json, attempts, max_attempts')
    .eq('status', 'pending')
    .lte('next_retry_at', now)
    .order('next_retry_at')
    .limit(limit)

  return (data ?? []).map((r: any) => ({
    id: r.id,
    destinationUrl: r.destination_url,
    payload: r.payload_json ?? {},
    attempts: r.attempts ?? 0,
    maxAttempts: r.max_attempts ?? MAX_ATTEMPTS,
  }))
}

/**
 * Lock deliveries for processing (pending -> running) to avoid concurrency. Returns locked rows.
 */
export async function getAndLockPendingDeliveries(limit: number): Promise<
  Array<{
    id: string
    destinationUrl: string
    payload: Record<string, unknown>
    attempts: number
    maxAttempts: number
    organizationId: string | null
  }>
> {
  const supabase = await createClient()
  const now = new Date().toISOString()
  const { data: rows } = await supabase
    .from('deliveries')
    .select('id, destination_url, payload_json, attempts, max_attempts, organization_id')
    .eq('status', 'pending')
    .lte('next_retry_at', now)
    .order('next_retry_at')
    .limit(limit)

  if (!rows?.length) return []
  const ids = rows.map((r: any) => r.id)
  await supabase
    .from('deliveries')
    .update({ status: 'running', updated_at: new Date().toISOString() })
    .in('id', ids)
  return rows.map((r: any) => ({
    id: r.id,
    destinationUrl: r.destination_url,
    payload: r.payload_json ?? {},
    attempts: r.attempts ?? 0,
    maxAttempts: r.max_attempts ?? MAX_ATTEMPTS,
    organizationId: r.organization_id ?? null,
  }))
}

/**
 * Mark delivery sent or failed; schedule retry with backoff.
 */
export async function recordDeliveryOutcome(
  deliveryId: string,
  success: boolean,
  errorMessage?: string
): Promise<void> {
  const supabase = await createClient()
  const { data: row } = await supabase
    .from('deliveries')
    .select('attempts, max_attempts')
    .eq('id', deliveryId)
    .single()

  const attempts = ((row as any)?.attempts ?? 0) + 1
  const maxAttempts = (row as any)?.max_attempts ?? MAX_ATTEMPTS

  if (success) {
    await supabase
      .from('deliveries')
      .update({
        status: 'sent',
        attempts,
        sent_at: new Date().toISOString(),
        last_error: null,
        next_retry_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', deliveryId)
  } else if (attempts >= maxAttempts) {
    await supabase
      .from('deliveries')
      .update({
        status: 'failed',
        attempts,
        last_error: errorMessage ?? 'Max attempts exceeded',
        next_retry_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', deliveryId)
  } else {
    const nextRetry = new Date(Date.now() + backoffMs(attempts))
    await supabase
      .from('deliveries')
      .update({
        attempts,
        last_error: errorMessage,
        next_retry_at: nextRetry.toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', deliveryId)
  }
}
