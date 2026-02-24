/**
 * Plan engine: policy gates (assumed/must_rely/irreversible, guardian) and plane choice.
 */

import { describe, it, expect } from 'vitest'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'

function baseOperational(overrides: Record<string, unknown> = {}) {
  return {
    subject: { type: 'ticket', fingerprint: 'fp1' },
    state: 'open',
    finality: 'soft',
    assumed: false,
    reliance: 'advisory',
    authority_stage: 'executed',
    effective_at: new Date().toISOString(),
    proof: {},
    canonical: false,
    truth_source: 'derived',
    ...overrides,
  }
}

describe('computeExecutionPlan', () => {
  it('returns plane=none when assumed=true', () => {
    const out = computeExecutionPlan({
      operational: baseOperational({ assumed: true }),
      guardianMode: 'normal',
      organizationId: 'org1',
      connectionId: 'conn1',
    })
    expect(out.plane).toBe('none')
    expect(out.reason).toBe('assumed_or_must_rely_or_irreversible')
    expect(out.steps).toHaveLength(0)
  })

  it('returns plane=none when reliance=must_rely', () => {
    const out = computeExecutionPlan({
      operational: baseOperational({ reliance: 'must_rely' }),
      guardianMode: 'normal',
      organizationId: 'org1',
      connectionId: 'conn1',
    })
    expect(out.plane).toBe('none')
    expect(out.reason).toBe('assumed_or_must_rely_or_irreversible')
  })

  it('returns plane=none when finality=irreversible', () => {
    const out = computeExecutionPlan({
      operational: baseOperational({ finality: 'irreversible' }),
      guardianMode: 'normal',
      organizationId: 'org1',
      connectionId: 'conn1',
    })
    expect(out.plane).toBe('none')
    expect(out.reason).toBe('assumed_or_must_rely_or_irreversible')
  })

  it('returns plane=none when guardian is halted', () => {
    const out = computeExecutionPlan({
      operational: baseOperational(),
      guardianMode: 'halted',
      organizationId: 'org1',
      connectionId: 'conn1',
      desiredEffect: { actionKey: 'comment', payload: {} },
    })
    expect(out.plane).toBe('none')
    expect(out.reason).toBe('guardian_halted')
  })

  it('returns plane=none when guardian is unsafe', () => {
    const out = computeExecutionPlan({
      operational: baseOperational(),
      guardianMode: 'unsafe',
      organizationId: 'org1',
      connectionId: 'conn1',
      desiredEffect: { actionKey: 'comment', payload: {} },
    })
    expect(out.plane).toBe('none')
    expect(out.reason).toBe('guardian_unsafe')
  })

  it('prefers connectors when connectionId present and desiredEffect given', () => {
    const out = computeExecutionPlan({
      operational: baseOperational(),
      guardianMode: 'normal',
      organizationId: 'org1',
      connectionId: 'conn1',
      desiredEffect: { actionKey: 'add_comment', payload: { body: 'Hi' } },
    })
    expect(out.plane).toBe('connectors')
    expect(out.steps).toHaveLength(1)
    expect(out.steps[0].actionKey).toBe('add_comment')
    expect(out.manualLoginRequired).toBe(false)
  })

  it('prefers sidecar when no connectionId but deviceId present', () => {
    const out = computeExecutionPlan({
      operational: baseOperational(),
      guardianMode: 'normal',
      organizationId: 'org1',
      deviceId: 'dev1',
      desiredEffect: { actionKey: 'comment', payload: {} },
    })
    expect(out.plane).toBe('sidecar')
    expect(out.steps).toHaveLength(1)
    expect(out.manualLoginRequired).toBe(false)
  })

  it('prefers runtime_node when only runtimeNodeAvailable', () => {
    const out = computeExecutionPlan({
      operational: baseOperational(),
      guardianMode: 'normal',
      organizationId: 'org1',
      runtimeNodeAvailable: true,
      desiredEffect: { actionKey: 'comment', payload: {} },
    })
    expect(out.plane).toBe('runtime_node')
    expect(out.steps).toHaveLength(1)
    expect(out.manualLoginRequired).toBe(false)
  })

  it('returns manualLoginRequired when no plane available', () => {
    const out = computeExecutionPlan({
      operational: baseOperational(),
      guardianMode: 'normal',
      organizationId: 'org1',
      desiredEffect: { actionKey: 'comment', payload: {} },
    })
    expect(out.plane).toBe('none')
    expect(out.manualLoginRequired).toBe(true)
    expect(out.reason).toBe('no_plane_available')
  })

  it('builds repair_drift step when diffResult has repairAllowed and recommendedRepairPlane', () => {
    const out = computeExecutionPlan({
      operational: baseOperational({ proof: { execution_event_id: 'ev1' } }),
      guardianMode: 'normal',
      organizationId: 'org1',
      connectionId: 'conn1',
      diffResult: {
        status: 'drift',
        repairAllowed: true,
        recommendedRepairPlane: 'cloud',
      },
    })
    expect(out.plane).toBe('connectors')
    expect(out.steps).toHaveLength(1)
    expect(out.steps[0].actionKey).toBe('repair_drift')
    expect(out.steps[0].payload.executionEventId).toBe('ev1')
  })

  it('returns no_plan_steps when no desiredEffect and no diffResult repair', () => {
    const out = computeExecutionPlan({
      operational: baseOperational(),
      guardianMode: 'normal',
      organizationId: 'org1',
      connectionId: 'conn1',
    })
    expect(out.plane).toBe('none')
    expect(out.steps).toHaveLength(0)
    expect(out.reason).toBe('no_plan_steps')
  })

  it('degraded mode filters to non-destructive only', () => {
    const out = computeExecutionPlan({
      operational: baseOperational(),
      guardianMode: 'degraded',
      organizationId: 'org1',
      connectionId: 'conn1',
      desiredEffect: { actionKey: 'comment', payload: {} },
    })
    expect(out.plane).toBe('connectors')
    expect(out.steps[0].nonDestructiveOnly).toBe(true)
  })
})
