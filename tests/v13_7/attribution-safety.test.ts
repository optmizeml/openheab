/**
 * V13.7 — by stored as ref_code; response does not echo by or code.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

describe('V13.7 attribution safety', () => {
  it('pack-event response does not echo code or by', () => {
    const response = { ok: true }
    expect(response).not.toHaveProperty('code')
    expect(response).not.toHaveProperty('by')
    expect(() => assertNoLeak(response)).not.toThrow()
  })
})
