/**
 * V13.7 — Malformed pack code => 404 contract.
 */

import { describe, it, expect } from 'vitest'
import { validatePackCode } from '@/lib/v13_7/pack-engine'

describe('V13.7 public pack page 404', () => {
  it('malformed code fails validatePackCode', () => {
    expect(validatePackCode('')).toBe(false)
    expect(validatePackCode('ab')).toBe(false)
    expect(validatePackCode('inv-alid')).toBe(false)
    expect(validatePackCode('a'.repeat(20))).toBe(false)
  })

  it('valid format passes validatePackCode', () => {
    expect(validatePackCode('ABC123')).toBe(true)
    expect(validatePackCode('A1B2C3D4E5')).toBe(true)
  })
})
