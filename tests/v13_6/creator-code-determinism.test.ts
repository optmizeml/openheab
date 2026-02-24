/**
 * V13.6 — Creator code: same org => same code; regex; validate.
 */

import { describe, it, expect } from 'vitest'
import { getCreatorCodeForOrg, validateCreatorCode } from '@/lib/v13_6/creator-codes'

describe('V13.6 creator code determinism', () => {
  it('same org produces same creator code', () => {
    const a = getCreatorCodeForOrg('org-123')
    const b = getCreatorCodeForOrg('org-123')
    expect(a).toBe(b)
  })

  it('different org produces different code', () => {
    const a = getCreatorCodeForOrg('org-1')
    const b = getCreatorCodeForOrg('org-2')
    expect(a).not.toBe(b)
  })

  it('code matches [A-Z0-9] and length 10', () => {
    const code = getCreatorCodeForOrg('org-xyz')
    expect(code).toMatch(/^[A-Z0-9]+$/)
    expect(code.length).toBe(10)
  })

  it('validateCreatorCode accepts valid codes', () => {
    expect(validateCreatorCode('ABC123XYZ0')).toBe(true)
    expect(validateCreatorCode('A1B2C3')).toBe(true)
    expect(validateCreatorCode('1234567890')).toBe(true)
  })

  it('validateCreatorCode rejects invalid', () => {
    expect(validateCreatorCode('')).toBe(false)
    expect(validateCreatorCode('abc')).toBe(false)
    expect(validateCreatorCode('short')).toBe(false)
    expect(validateCreatorCode('has-dash')).toBe(false)
    expect(validateCreatorCode('has space')).toBe(false)
    expect(validateCreatorCode('a'.repeat(17))).toBe(false)
  })
})
