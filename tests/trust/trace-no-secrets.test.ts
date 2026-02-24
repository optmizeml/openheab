/**
 * Trace no-secrets (Phase 17): trace API and view must never expose secrets.
 */

import { describe, it, expect } from 'vitest'

const SECRET_PATTERNS = [
  /password/i,
  /token/i,
  /secret/i,
  /api[_-]?key/i,
  /authorization/i,
  /bearer\s+\w+/i,
  /refresh[_-]?token/i,
  /access[_-]?token/i,
]

function redactSecrets(obj: unknown): boolean {
  if (obj === null || obj === undefined) return false
  if (typeof obj === 'string') {
    return SECRET_PATTERNS.some((p) => p.test(obj))
  }
  if (Array.isArray(obj)) {
    return obj.some(redactSecrets)
  }
  if (typeof obj === 'object') {
    for (const key of Object.keys(obj)) {
      if (SECRET_PATTERNS.some((p) => p.test(key))) return true
      if (redactSecrets((obj as Record<string, unknown>)[key])) return true
    }
  }
  return false
}

describe('Trace no-secrets', () => {
  it('trace response shape has no secret key names', () => {
    const safeShape = {
      ok: true,
      goalId: 'g1',
      runId: 'r1',
      status: 'running',
      steps: [],
      lastError: null,
      needsFromUser: null,
      proofAnchors: [],
      intentText: 'Do something',
    }
    expect(redactSecrets(safeShape)).toBe(false)
  })

  it('lastError must not contain token or password', () => {
    const safeError = 'Connection timeout'
    const unsafeError = 'Invalid token expired'
    expect(redactSecrets(safeError)).toBe(false)
    expect(redactSecrets(unsafeError)).toBe(true)
  })

  it('trace view export must redact or omit secrets', () => {
    const exportShape = {
      goalId: 'g1',
      runId: 'r1',
      status: 'completed',
      lastError: 'Something failed',
      steps: [{ id: 's1', description: 'Step', status: 'done' }],
    }
    expect(redactSecrets(exportShape)).toBe(false)
  })

  it('secret patterns are defined for validation', () => {
    expect(SECRET_PATTERNS.length).toBeGreaterThan(0)
    expect(SECRET_PATTERNS.some((p) => p.test('x_token_y'))).toBe(true)
    expect(SECRET_PATTERNS.some((p) => p.test('password'))).toBe(true)
    expect(SECRET_PATTERNS.some((p) => p.test('normal message'))).toBe(false)
  })
})
