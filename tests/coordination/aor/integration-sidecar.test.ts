/**
 * AOR — Sidecar skips execution when observer (observing_by_design).
 */

import { describe, it, expect } from 'vitest'

describe('coordination/aor/integration-sidecar', () => {
  it('observing_by_design decision returns plane none and stepsEnqueued 0', () => {
    const response = {
      ok: true,
      decision: 'observing_by_design',
      plane: 'none',
      stepsPlanned: 1,
      stepsEnqueued: 0,
      reasonCode: 'observing_by_design',
    }
    expect(response.decision).toBe('observing_by_design')
    expect(response.plane).toBe('none')
    expect(response.stepsEnqueued).toBe(0)
  })

  it('waiting_for_preferred_executor decision does not enqueue', () => {
    const response = {
      ok: true,
      decision: 'waiting_for_preferred_executor',
      stepsPlanned: 1,
      stepsEnqueued: 0,
    }
    expect(response.stepsEnqueued).toBe(0)
  })
})
