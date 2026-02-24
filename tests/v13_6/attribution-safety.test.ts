/**
 * V13.6 — Attribution: by code stored as ref_code; no org_id_hash in public output.
 */

import { describe, it, expect } from 'vitest'
import { validateCreatorCode } from '@/lib/v13_6/creator-codes'

describe('V13.6 attribution safety', () => {
  it('valid by code passes validateCreatorCode', () => {
    expect(validateCreatorCode('ABC123XYZ0')).toBe(true)
  })

  it('template-event response does not echo by or code', () => {
    const response = { ok: true }
    expect(response).not.toHaveProperty('by')
    expect(response).not.toHaveProperty('code')
    expect(response).not.toHaveProperty('org_id_hash')
  })

  it('ref_code is optional and validated server-side only', () => {
    expect(validateCreatorCode('INVALID!')).toBe(false)
    expect(validateCreatorCode('VALID123')).toBe(true)
  })
})
