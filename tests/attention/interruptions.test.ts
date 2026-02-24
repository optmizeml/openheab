/**
 * Interruptions: conditions that require user attention.
 */

import { describe, it, expect } from 'vitest'
import { isInterruption, getInterruptionType } from '@/lib/attention/interruptions'

describe('interruptions', () => {
  it('user_action_required: manual login', () => {
    const event = {
      status: 'blocked',
      sourceType: 'sidecar',
      humanSummary: 'Manual login required',
      reasonCode: 'manual_login_required',
    }
    expect(isInterruption(event)).toBe(true)
    expect(getInterruptionType(event)).toBe('user_action_required')
  })

  it('user_action_required: blocked by scope', () => {
    const event = {
      status: 'blocked',
      sourceType: 'sidecar',
      humanSummary: 'Execution blocked',
      reasonCode: 'blocked_by_scope',
    }
    expect(isInterruption(event)).toBe(true)
    expect(getInterruptionType(event)).toBe('user_action_required')
  })

  it('conflict_detected: conflict reason code', () => {
    const event = {
      status: 'blocked',
      sourceType: 'sidecar',
      humanSummary: 'Conflict detected',
      reasonCode: 'conflict',
    }
    expect(isInterruption(event)).toBe(true)
    expect(getInterruptionType(event)).toBe('conflict_detected')
  })

  it('safety_pause: blocked_guardian', () => {
    const event = {
      status: 'blocked',
      sourceType: 'sidecar',
      humanSummary: 'Execution paused',
      reasonCode: 'blocked_guardian',
    }
    expect(isInterruption(event)).toBe(true)
    expect(getInterruptionType(event)).toBe('safety_pause')
  })

  it('safety_pause: EXECUTION_DISABLED', () => {
    const event = {
      status: 'blocked',
      sourceType: 'sidecar',
      humanSummary: 'Execution disabled',
      reasonCode: 'EXECUTION_DISABLED',
    }
    expect(isInterruption(event)).toBe(true)
    expect(getInterruptionType(event)).toBe('safety_pause')
  })

  it('external_disagreement: settlement blocked', () => {
    const event = {
      status: 'blocked',
      sourceType: 'settlement',
      humanSummary: 'Settlement failed',
      reasonCode: null,
    }
    expect(isInterruption(event)).toBe(true)
    expect(getInterruptionType(event)).toBe('external_disagreement')
  })

  it('not interruption: normal executed event', () => {
    const event = {
      status: 'executed',
      sourceType: 'sidecar',
      humanSummary: 'Step completed',
      reasonCode: null,
    }
    expect(isInterruption(event)).toBe(false)
    expect(getInterruptionType(event)).toBeNull()
  })
})
