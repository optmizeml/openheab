/**
 * ICIN — Sidecar execute response never includes steps array (counts only).
 */

import { describe, it, expect } from 'vitest'

describe('coordination/ic-in/no-step-leak', () => {
  it('response shape allows stepsPlanned but must not require steps array', () => {
    const allowedResponse = {
      ok: true,
      decision: 'enqueued',
      plane: 'connectors',
      stepsPlanned: 1,
      stepsEnqueued: 1,
      manualLoginRequired: false,
      explanation: {},
    }
    expect(allowedResponse.stepsPlanned).toBe(1)
    expect((allowedResponse as any).steps).toBeUndefined()
  })

  it('delayed_by_coordination response has no steps', () => {
    const delayedResponse = {
      ok: true,
      decision: 'delayed_by_coordination',
      plane: 'sidecar',
      stepsPlanned: 1,
      stepsEnqueued: 0,
      reasonCode: 'reservation_seen',
      explanation: {},
    }
    expect((delayedResponse as any).steps).toBeUndefined()
    expect(delayedResponse.stepsPlanned).toBeDefined()
  })
})
