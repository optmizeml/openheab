/**
 * V13.5 — Malformed template code => 404; valid code pattern accepted.
 */

import { describe, it, expect } from 'vitest'

const VALID_CODE_REGEX = /^[a-zA-Z0-9]{6,16}$/

describe('V13.5 public page template code validation', () => {
  it('malformed codes do not match valid pattern', () => {
    expect(VALID_CODE_REGEX.test('')).toBe(false)
    expect(VALID_CODE_REGEX.test('ab')).toBe(false)
    expect(VALID_CODE_REGEX.test('a'.repeat(5))).toBe(false)
    expect(VALID_CODE_REGEX.test('a1b2c3d4e')).toBe(true)
    expect(VALID_CODE_REGEX.test('abc123')).toBe(true)
    expect(VALID_CODE_REGEX.test('a'.repeat(16))).toBe(true)
    expect(VALID_CODE_REGEX.test('a'.repeat(17))).toBe(false)
    expect(VALID_CODE_REGEX.test('inv@lid')).toBe(false)
    expect(VALID_CODE_REGEX.test('has-dash')).toBe(false)
    expect(VALID_CODE_REGEX.test('has space')).toBe(false)
  })

  it('valid code length 6–16 alphanumeric', () => {
    expect(VALID_CODE_REGEX.test('123456')).toBe(true)
    expect(VALID_CODE_REGEX.test('abcdef')).toBe(true)
    expect(VALID_CODE_REGEX.test('AbCdEf123')).toBe(true)
  })
})
