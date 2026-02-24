/**
 * V12.3 — Data Integrity Assertions
 * Fail build if any response contains forbidden keys.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'

describe('V12.3 Data Integrity', () => {
  it('does not throw for clean response', () => {
    expect(() => assertNoLeak({ status: 'executed', message: 'Handling it.' })).not.toThrow()
  })

  it('throws for plan.steps', () => {
    expect(() => assertNoLeak({ status: 'executed', steps: [] })).toThrow(/Forbidden key/)
  })

  it('throws for payload', () => {
    expect(() => assertNoLeak({ status: 'executed', payload: {} })).toThrow(/Forbidden key/)
  })

  it('throws for org_id', () => {
    expect(() => assertNoLeak({ status: 'executed', org_id: 'org_123' })).toThrow(/Forbidden key/)
  })

  it('throws for internal_id', () => {
    expect(() => assertNoLeak({ status: 'executed', internal_id: 'x' })).toThrow(/Forbidden key/)
  })

  it('sanitizeResponse strips forbidden keys', () => {
    const out = sanitizeResponse({
      status: 'executed',
      org_id: 'org_123',
      payload: {},
      message: 'OK',
    })
    expect(out).not.toHaveProperty('org_id')
    expect(out).not.toHaveProperty('payload')
    expect(out.status).toBe('executed')
    expect(out.message).toBe('OK')
  })
})
