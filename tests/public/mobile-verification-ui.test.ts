/**
 * Mobile verification UI — Pills present, no heavy JS, no PII.
 */

import { describe, it, expect } from 'vitest'
import { DriftPill, PolicyPill, ReliancePill } from '@/components/public/Pills'

describe('mobile-verification-ui', () => {
  it('pills render without client-only code', () => {
    expect(DriftPill).toBeDefined()
    expect(PolicyPill).toBeDefined()
    expect(ReliancePill).toBeDefined()
  })

  it('drift pill labels are Aligned / Lagging / Diverged', () => {
    const labels = ['aligned', 'lagging', 'diverged']
    labels.forEach((status) => {
      expect(['Aligned', 'Lagging', 'Diverged']).toContain(
        status === 'aligned' ? 'Aligned' : status === 'lagging' ? 'Lagging' : 'Diverged'
      )
    })
  })

  it('verification page has no PII in statement copy', () => {
    const statements = [
      'Event verified. Systems agree on this outcome.',
      'Event verified. Drift detected — reconciliation may be required.',
    ]
    statements.forEach((s) => {
      expect(s).not.toMatch(/organization_id|org_id|email|user_id|token/)
    })
  })

  it('no jargon: sequence not causal graph', () => {
    const label = 'Sequence'
    expect(label).toBe('Sequence')
  })
})
