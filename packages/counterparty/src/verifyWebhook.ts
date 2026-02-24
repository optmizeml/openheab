/**
 * Webhook verifier — HMAC signature, timestamp, replay window
 */

import { createHmac, timingSafeEqual } from 'crypto'

const REPLAY_WINDOW_MS = 5 * 60 * 1000 // 5 minutes
const SIGNATURE_HEADER = 'x-executionos-signature'
const TIMESTAMP_HEADER = 'x-executionos-timestamp'
const NONCE_HEADER = 'x-executionos-nonce'

export interface VerifyExecutionOSWebhookResult {
  valid: boolean
  error?: 'missing_signature' | 'invalid_signature' | 'stale_timestamp' | 'replay_nonce'
}

/**
 * Verify ExecutionOS webhook: HMAC signature, timestamp within replay window, optional nonce for replay protection.
 */
export function verifyExecutionOSWebhook(
  headers: Record<string, string | undefined>,
  rawBody: string | Buffer,
  secret: string
): VerifyExecutionOSWebhookResult {
  const signature = headers[SIGNATURE_HEADER] ?? headers['x-executionos-signature']
  const timestamp = headers[TIMESTAMP_HEADER] ?? headers['x-executionos-timestamp']
  const nonce = headers[NONCE_HEADER] ?? headers['x-executionos-nonce']

  if (!signature || !timestamp) {
    return { valid: false, error: 'missing_signature' }
  }

  const ts = parseInt(timestamp, 10)
  if (Number.isNaN(ts)) {
    return { valid: false, error: 'stale_timestamp' }
  }
  const now = Date.now()
  if (Math.abs(now - ts) > REPLAY_WINDOW_MS) {
    return { valid: false, error: 'stale_timestamp' }
  }

  const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8')
  const payload = `${timestamp}.${nonce ?? ''}.${body}`
  const expected = createHmac('sha256', secret).update(payload).digest('hex')
  const sigBuf = Buffer.from(signature, 'hex')
  const expBuf = Buffer.from(expected, 'hex')
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, error: 'invalid_signature' }
  }

  return { valid: true }
}

/**
 * Build signature for outbound webhook payload (for testing or mirroring).
 */
export function signWebhookPayload(
  payload: string,
  secret: string,
  options?: { timestamp?: number; nonce?: string }
): { signature: string; timestamp: string; nonce: string } {
  const timestamp = options?.timestamp ?? Date.now()
  const nonce = options?.nonce ?? `n-${Date.now()}-${Math.random().toString(36).slice(2)}`
  const toSign = `${timestamp}.${nonce}.${payload}`
  const signature = createHmac('sha256', secret).update(toSign).digest('hex')
  return { signature, timestamp: String(timestamp), nonce }
}
