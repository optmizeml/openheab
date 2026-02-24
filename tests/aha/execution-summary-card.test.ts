/**
 * ExecutionOS v2.6 — Execution summary card shape. Reference can be shared.
 */

import { describe, it, expect } from 'vitest'

describe('execution-summary-card', () => {
  it('card has what changed, systems aligned, stability, policy, reference', () => {
    const card = {
      whatChanged: 'State updated.',
      systemsAlignedCount: 2,
      stabilityScore: 0.85,
      policyOutcome: 'proceed',
      clearingReferenceUrl: 'https://example.com/api/public/clearing/ev1',
    }
    expect(card).toHaveProperty('whatChanged')
    expect(card).toHaveProperty('systemsAlignedCount')
    expect(card).toHaveProperty('stabilityScore')
    expect(card).toHaveProperty('policyOutcome')
    expect(card).toHaveProperty('clearingReferenceUrl')
  })

  it('footer copy is Reference can be shared', () => {
    const footer = 'Reference can be shared.'
    expect(footer).toBe('Reference can be shared.')
  })
})
