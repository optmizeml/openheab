/**
 * ExecutionOS v3.5 — Cross-system obligation rules are deterministic. No ML.
 */

import { describe, it, expect } from 'vitest'
import { buildObligationSignals, computeAnomalyScore, ACCESS_GRANT_DELAY_MINUTES } from '@/lib/surface/obligation-detector'

describe('cross-system-obligation', () => {
  it('invoice_paid without access_granted after delay sets signal', () => {
    const past = new Date(Date.now() - (ACCESS_GRANT_DELAY_MINUTES + 5) * 60 * 1000).toISOString()
    const s = buildObligationSignals({
      invoice_paid_at: past,
      access_granted_at: null,
    })
    expect(s.invoice_paid_no_access).toBe(true)
    expect(computeAnomalyScore(s)).toBeGreaterThanOrEqual(1)
  })

  it('deployment_failed without retry sets signal', () => {
    const s = buildObligationSignals({
      deployment_failed: true,
      deployment_retry_at: null,
    })
    expect(s.deployment_failed_no_retry).toBe(true)
  })

  it('deterministic: same inputs yield same score', () => {
    const snap = { ticket_open_hours: 25 }
    const a = computeAnomalyScore(buildObligationSignals(snap))
    const b = computeAnomalyScore(buildObligationSignals(snap))
    expect(a).toBe(b)
  })
})
