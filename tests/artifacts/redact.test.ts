/**
 * Artifact redaction tests.
 * Payloads must not contain secret patterns.
 */

import { describe, it, expect } from 'vitest'
import { redactPayload } from '@/lib/artifacts/redact'

describe('redactPayload', () => {
  it('redacts email addresses', () => {
    const input = { text: 'Contact john@example.com for details' }
    const out = redactPayload(input) as Record<string, unknown>
    expect(out.text).not.toContain('john@example.com')
    expect(out.text).toContain('[redacted]')
  })

  it('redacts tokens in keys', () => {
    const input = { auth_token: 'secret123', name: 'Alice' }
    const out = redactPayload(input) as Record<string, unknown>
    expect(out.auth_token).toBe('[redacted]')
    expect(out.name).toBe('Alice')
  })

  it('redacts Bearer tokens in strings', () => {
    const input = { header: 'Authorization: Bearer sk-abc123xyz' }
    const out = redactPayload(input) as Record<string, unknown>
    expect(out.header).not.toContain('sk-abc123xyz')
  })

  it('preserves non-secret data', () => {
    const input = { title: 'Handled.', bullets: ['Did X', 'Did Y'] }
    const out = redactPayload(input) as Record<string, unknown>
    expect(out.title).toBe('Handled.')
    expect((out.bullets as string[])[0]).toBe('Did X')
  })
})
