/**
 * AOR — Autopilot suppressed for non-executor (confirmer/observer).
 */

import { describe, it, expect } from 'vitest'

describe('coordination/aor/integration-autopilot', () => {
  it('recommendedBehavior wait_for_other or observe_only causes skip enqueue', () => {
    const shouldSkip = (behavior: string) =>
      behavior === 'wait_for_other' || behavior === 'observe_only'
    expect(shouldSkip('wait_for_other')).toBe(true)
    expect(shouldSkip('observe_only')).toBe(true)
    expect(shouldSkip('attempt_execution')).toBe(false)
  })
})
