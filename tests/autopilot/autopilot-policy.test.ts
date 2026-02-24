/**
 * Phase 44 — Autopilot policy. isAutopilotAllowed only when safe conditions hold.
 */

import { describe, it, expect } from 'vitest'
import { isAutopilotAllowed } from '@/lib/autopilot/policy'

describe('autopilot policy', () => {
  const base = {
    behaviorModeAtLeastPassive: true,
    intentPending: true,
    hasScopeBinding: true,
    plane: 'connectors' as const,
    assumed: false,
    reliance: 'advisory',
    finality: 'soft',
  }

  it('allows when guardian normal and all conditions met', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'normal',
      })
    ).toBe(true)
  })

  it('denies when guardian halted', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'halted',
      })
    ).toBe(false)
  })

  it('denies when guardian unsafe', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'unsafe',
      })
    ).toBe(false)
  })

  it('allows when guardian degraded (non-destructive only)', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'degraded',
      })
    ).toBe(true)
  })

  it('denies when assumed', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'normal',
        assumed: true,
      })
    ).toBe(false)
  })

  it('denies when must_rely', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'normal',
        reliance: 'must_rely',
      })
    ).toBe(false)
  })

  it('denies when irreversible', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'normal',
        finality: 'irreversible',
      })
    ).toBe(false)
  })

  it('denies when no scope binding', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'normal',
        hasScopeBinding: false,
      })
    ).toBe(false)
  })

  it('denies when not passive and no intent pending', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'normal',
        behaviorModeAtLeastPassive: false,
        intentPending: false,
      })
    ).toBe(false)
  })

  it('allows when intent pending even if not passive', () => {
    expect(
      isAutopilotAllowed({
        ...base,
        guardianMode: 'normal',
        behaviorModeAtLeastPassive: false,
        intentPending: true,
      })
    ).toBe(true)
  })
})
