/**
 * ExecutionOS v3.5 — Anomaly score is deterministic; threshold gates suggestion.
 */

import { describe, it, expect } from 'vitest'
import {
  computeAnomalyScore,
  buildObligationSignals,
  TICKET_OPEN_THRESHOLD_HOURS,
  STALE_STATE_HOURS,
} from '@/lib/surface/obligation-detector'

describe('anomaly-threshold', () => {
  it('computeAnomalyScore is deterministic', () => {
    const signals = { ticket_open_stale: true }
    expect(computeAnomalyScore(signals)).toBe(1)
    expect(computeAnomalyScore({})).toBe(0)
  })

  it('multiple signals sum', () => {
    expect(
      computeAnomalyScore({
        ticket_open_stale: true,
        drift_detected: true,
      })
    ).toBe(2)
  })

  it('buildObligationSignals with ticket_open_hours >= 24 sets ticket_open_stale', () => {
    const s = buildObligationSignals({ ticket_open_hours: 25 })
    expect(s.ticket_open_stale).toBe(true)
  })

  it('TICKET_OPEN_THRESHOLD_HOURS is 24', () => {
    expect(TICKET_OPEN_THRESHOLD_HOURS).toBe(24)
  })

  it('STALE_STATE_HOURS is defined', () => {
    expect(STALE_STATE_HOURS).toBeGreaterThan(0)
  })
})
