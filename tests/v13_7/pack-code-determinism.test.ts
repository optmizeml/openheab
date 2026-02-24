/**
 * V13.7 — packCodeFromDefinition stable; validatePackCode works.
 */

import { describe, it, expect } from 'vitest'
import { packCodeFromDefinition, validatePackCode } from '@/lib/v13_7/pack-engine'

describe('V13.7 pack code determinism', () => {
  it('packCodeFromDefinition is stable for same input', () => {
    const def = {
      title: 'Billing Starter Pack',
      summary: 'Check billing.',
      category: 'billing',
      required_system_categories: ['billing'],
      template_codes: ['abc123'],
      approval_mode: 'confirm_once' as const,
    }
    const a = packCodeFromDefinition(def)
    const b = packCodeFromDefinition(def)
    expect(a).toBe(b)
    expect(a.length).toBe(10)
    expect(a).toMatch(/^[A-Z0-9]+$/)
  })

  it('validatePackCode accepts 6–16 A-Z0-9', () => {
    expect(validatePackCode('ABC123')).toBe(true)
    expect(validatePackCode('A1B2C3D4E5')).toBe(true)
    expect(validatePackCode('1234567890123456')).toBe(true)
  })

  it('validatePackCode rejects too short', () => {
    expect(validatePackCode('ABC12')).toBe(false)
    expect(validatePackCode('')).toBe(false)
  })

  it('validatePackCode rejects invalid chars', () => {
    expect(validatePackCode('abc-123')).toBe(false)
    expect(validatePackCode('a b')).toBe(false)
  })
})
