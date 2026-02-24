/**
 * V6 — Security Input Sanitization Tests
 */

import { describe, it, expect } from 'vitest'
import { sanitizeCommandText } from '@/lib/security/v6-input-sanitization'

describe('V6 Input Sanitization', () => {
  it('should reject HTML/script injection attempts', () => {
    const script = sanitizeCommandText('<script>alert("xss")</script>')
    expect(script.valid).toBe(false)
    expect(script.error).toContain('dangerous')

    const iframe = sanitizeCommandText('<iframe src="evil.com"></iframe>')
    expect(iframe.valid).toBe(false)

    const onclick = sanitizeCommandText('Click <a onclick="evil()">here</a>')
    expect(onclick.valid).toBe(false)
  })

  it('should enforce max text length 1000 chars', () => {
    const longText = 'a'.repeat(1001)
    const result = sanitizeCommandText(longText)
    expect(result.valid).toBe(false)
    expect(result.error).toContain('maximum length')
  })

  it('should allow valid text', () => {
    const valid = sanitizeCommandText('Send email to john@example.com')
    expect(valid.valid).toBe(true)
    expect(valid.sanitized).toBeTruthy()
  })

  it('should strip HTML tags from valid input', () => {
    const withTags = sanitizeCommandText('Hello <b>world</b>')
    const result = sanitizeCommandText(withTags.sanitized)
    expect(result.valid).toBe(true)
    expect(result.sanitized).not.toContain('<b>')
  })
})
