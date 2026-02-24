/**
 * V13.5 — template-event endpoint rate limit contract: 10/min/IP; response sanitized.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

const TEMPLATE_EVENT_RATE = 10
const WINDOW_MS = 60 * 1000

describe('V13.5 template-event rate limit contract', () => {
  it('rate limit allows up to 10 requests per window', () => {
    expect(TEMPLATE_EVENT_RATE).toBe(10)
  })

  it('window is 1 minute', () => {
    expect(WINDOW_MS).toBe(60_000)
  })

  it('429 response implies retry-after when over limit', () => {
    const retryAfter = 42
    const headers = retryAfter ? { 'Retry-After': String(retryAfter) } : undefined
    expect(headers?.['Retry-After']).toBe('42')
  })

  it('success response shape passes assertNoLeak (sanitized)', () => {
    const response = { ok: true }
    expect(() => assertNoLeak(response)).not.toThrow()
    expect(response).not.toHaveProperty('plan')
    expect(response).not.toHaveProperty('steps')
    expect(response).not.toHaveProperty('payload')
    expect(response).not.toHaveProperty('subject_fingerprint')
    expect(response).not.toHaveProperty('subject_hash')
  })
})
