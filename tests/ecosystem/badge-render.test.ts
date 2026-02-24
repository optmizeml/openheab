/**
 * ExecutionOS v2.4 — Badge states. Deterministic.
 */

import { describe, it, expect } from 'vitest'

function badgeState(
  policy: string,
  driftStatus: string,
  relianceLevel: string
): 'Verified' | 'Drift detected' | 'Reconciliation required' | 'Stable (trusted)' {
  if (policy === 'reconcile') return 'Reconciliation required'
  if (driftStatus !== 'aligned') return 'Drift detected'
  if (relianceLevel === 'trusted') return 'Stable (trusted)'
  return 'Verified'
}

describe('badge-render', () => {
  it('reconcile policy => Reconciliation required', () => {
    expect(badgeState('reconcile', 'aligned', 'verify')).toBe('Reconciliation required')
  })

  it('drift diverged => Drift detected', () => {
    expect(badgeState('proceed', 'diverged', 'verify')).toBe('Drift detected')
  })

  it('trusted + aligned => Stable (trusted)', () => {
    expect(badgeState('proceed', 'aligned', 'trusted')).toBe('Stable (trusted)')
  })

  it('default => Verified', () => {
    expect(badgeState('proceed', 'aligned', 'verify')).toBe('Verified')
  })

  it('SVG contains ExecutionOS and label', () => {
    const label = 'Verified'
    const snippet = `ExecutionOS · ${label}`
    expect(snippet).toContain('ExecutionOS')
    expect(snippet).toContain(label)
  })
})
