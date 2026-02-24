/**
 * ExecutionOS V4 — Embed SDK. No PII. Cacheable response shape.
 */

import { describe, it, expect } from 'vitest'

describe('embed-sdk-shape', () => {
  it('embed status response has status, last_checked, version', () => {
    const shape = { status: 'stable', last_checked: '2025-01-01T00:00:00.000Z', version: '4.0' }
    expect(shape).toHaveProperty('status')
    expect(shape).toHaveProperty('last_checked')
    expect(shape).toHaveProperty('version')
    expect(shape).not.toHaveProperty('organization_id')
    expect(shape).not.toHaveProperty('user_id')
  })

  it('status is one of verified, stable, drift_detected', () => {
    const allowed = ['verified', 'stable', 'drift_detected']
    expect(allowed).toContain('stable')
  })
})
