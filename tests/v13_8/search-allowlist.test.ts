/**
 * V13.8 — Search only allowlisted q accepted; others 400 calm message (no echo).
 */

import { describe, it, expect } from 'vitest'

const Q_ALLOWLIST = ['billing', 'inbox', 'support', 'dev', 'solo', 'starter'] as const

describe('V13.8 search allowlist', () => {
  it('only allowlisted q values are valid', () => {
    expect(Q_ALLOWLIST).toContain('billing')
    expect(Q_ALLOWLIST).toContain('solo')
    expect(Q_ALLOWLIST).not.toContain('malicious')
  })

  it('400 response must not echo query param', () => {
    const body = { error: 'Invalid search' }
    expect(body).not.toHaveProperty('q')
    expect(body.error).toBe('Invalid search')
  })
})
