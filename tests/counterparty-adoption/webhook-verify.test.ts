/**
 * COUNTERPARTY ADOPTION LAYER — Webhook verification tests
 * 2) Webhook verification rejects wrong signature and stale timestamp
 */

import { describe, it, expect } from 'vitest'
import { verifyExecutionOSWebhook, signWebhookPayload } from '../../packages/counterparty/src/verifyWebhook'

describe('verifyExecutionOSWebhook', () => {
  const secret = 'test-webhook-secret'
  const body = JSON.stringify({ event: 'authoritative_state_changed', state: 'valid' })

  it('rejects missing signature', () => {
    const result = verifyExecutionOSWebhook({}, body, secret)
    expect(result.valid).toBe(false)
    expect(result.error).toBe('missing_signature')
  })

  it('rejects invalid signature', () => {
    const { timestamp, nonce } = signWebhookPayload(body, secret)
    const result = verifyExecutionOSWebhook(
      {
        'x-executionos-signature': 'wronghex',
        'x-executionos-timestamp': timestamp,
        'x-executionos-nonce': nonce,
      },
      body,
      secret
    )
    expect(result.valid).toBe(false)
    expect(result.error).toBe('invalid_signature')
  })

  it('rejects stale timestamp', () => {
    const { signature, nonce } = signWebhookPayload(body, secret, {
      timestamp: Date.now() - 10 * 60 * 1000,
    })
    const result = verifyExecutionOSWebhook(
      {
        'x-executionos-signature': signature,
        'x-executionos-timestamp': String(Date.now() - 10 * 60 * 1000),
        'x-executionos-nonce': nonce,
      },
      body,
      secret
    )
    expect(result.valid).toBe(false)
    expect(result.error).toBe('stale_timestamp')
  })

  it('accepts valid signature and fresh timestamp', () => {
    const { signature, timestamp, nonce } = signWebhookPayload(body, secret)
    const result = verifyExecutionOSWebhook(
      {
        'x-executionos-signature': signature,
        'x-executionos-timestamp': timestamp,
        'x-executionos-nonce': nonce,
      },
      body,
      secret
    )
    expect(result.valid).toBe(true)
  })
})
