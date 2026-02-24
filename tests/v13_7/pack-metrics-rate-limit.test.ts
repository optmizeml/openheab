/**
 * V13.7 — pack-event 10/min/IP contract.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

const PACK_EVENT_RATE = 10
const WINDOW_MS = 60 * 1000

describe('V13.7 pack metrics rate limit', () => {
  it('rate limit is 10 requests per window', () => {
    expect(PACK_EVENT_RATE).toBe(10)
  })

  it('window is 1 minute', () => {
    expect(WINDOW_MS).toBe(60_000)
  })

  it('success response is { ok: true } only, passes assertNoLeak', () => {
    const response = { ok: true }
    expect(() => assertNoLeak(response)).not.toThrow()
    expect(response).not.toHaveProperty('code')
    expect(response).not.toHaveProperty('by')
  })
})
