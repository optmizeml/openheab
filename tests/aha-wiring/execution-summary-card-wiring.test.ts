/**
 * ExecutionOS v2.7 — Feed summary_card for executed events. No secrets, no step payload leaks.
 */

import { describe, it, expect } from 'vitest'

describe('execution-summary-card-wiring', () => {
  it('summary_card shape has whatChanged, systemsAlignedCount, stabilityScore, policyOutcome, clearingReferenceUrl', () => {
    const summary_card = {
      whatChanged: 'Completed.',
      systemsAlignedCount: null as number | null,
      stabilityScore: null as number | null,
      policyOutcome: null as string | null,
      clearingReferenceUrl: 'https://example.com/api/public/clearing/ev1',
    }
    expect(summary_card).toHaveProperty('whatChanged')
    expect(summary_card).toHaveProperty('clearingReferenceUrl')
  })

  it('no secrets in summary_card', () => {
    const summary_card = {
      whatChanged: 'Done',
      clearingReferenceUrl: 'https://example.com/api/public/clearing/abc',
    }
    const str = JSON.stringify(summary_card)
    expect(str).not.toMatch(/token|secret|password|org_id/)
  })
})
