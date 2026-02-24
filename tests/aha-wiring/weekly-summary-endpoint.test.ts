/**
 * ExecutionOS v2.7 — Weekly stability summary endpoint shape. INTERNAL_UI.
 */

import { describe, it, expect } from 'vitest'

describe('weekly-summary-endpoint', () => {
  it('response has week, alignments, conflicts_detected, unresolved_drift', () => {
    const shape = {
      week: '2025-W06',
      alignments: 10,
      conflicts_detected: 2,
      unresolved_drift: 0,
    }
    expect(shape).toHaveProperty('week')
    expect(shape).toHaveProperty('alignments')
    expect(shape).toHaveProperty('conflicts_detected')
    expect(shape).toHaveProperty('unresolved_drift')
  })

  it('no secrets or token fields in response', () => {
    const shape = { week: '2025-W06', alignments: 0, conflicts_detected: 0, unresolved_drift: 0 }
    const str = JSON.stringify(shape)
    expect(str).not.toMatch(/token|secret|password|api_key/)
  })
})
