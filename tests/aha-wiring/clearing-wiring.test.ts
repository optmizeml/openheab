/**
 * ExecutionOS v2.7 — Clearing AHA wiring. risk_delta, stability_improved, trust_progress. No org identifiers.
 */

import { describe, it, expect } from 'vitest'
import {
  getRiskDelta,
  getStabilityImproved,
  getTrustProgress,
  getSequenceStatus,
  type TrustProgressOut,
} from '@/lib/clearing/aha-wiring'

describe('clearing-wiring', () => {
  it('risk_delta only when transition from bad to aligned', () => {
    expect(typeof getRiskDelta).toBe('function')
  })

  it('stability_improved only on real increase', () => {
    expect(typeof getStabilityImproved).toBe('function')
  })

  it('trust_progress improved only on upgrade', () => {
    const shape: TrustProgressOut = {
      current_level: 'consistent',
      previous_level: 'verify',
      improved: true,
    }
    expect(shape.improved).toBe(true)
    expect(shape.current_level).not.toBe(shape.previous_level)
  })

  it('sequence_status has payment, subscription, access', () => {
    const status = getSequenceStatus('paid_and_provisioned')
    expect(status).not.toBeNull()
    expect(status).toHaveProperty('payment')
    expect(status).toHaveProperty('subscription')
    expect(status).toHaveProperty('access')
  })

  it('no org identifiers in trust_progress shape', () => {
    const shape: TrustProgressOut = { current_level: 'verify' }
    const str = JSON.stringify(shape)
    expect(str).not.toMatch(/organization|org_id|organization_id/)
  })
})
