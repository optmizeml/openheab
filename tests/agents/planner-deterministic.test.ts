/**
 * Deterministic Planner Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { DeterministicPlanner } from '@/lib/agents/planners/deterministic'
import type { PlannerInput } from '@/lib/agents/planner'
import type { OperationalState } from '@/lib/standard/state-primitive'

describe('Deterministic Planner', () => {
  const planner = new DeterministicPlanner()

  const createOperationalState = (overrides?: Partial<OperationalState>): OperationalState => ({
    subject: { type: 'invoice', fingerprint: 'inv-123' },
    state: 'pending',
    assumed: false,
    reliance: 'verified',
    finality: 'reversible',
    authority_stage: 'settled',
    effective_at: new Date().toISOString(),
    proof: {},
    canonical: false,
    truth_source: 'synthetic',
    ...overrides,
  })

  const createInput = (overrides?: Partial<PlannerInput>): PlannerInput => ({
    orgId: '00000000-0000-0000-0000-000000000001',
    subject: { type: 'invoice', fingerprint: 'inv-123' },
    operationalState: createOperationalState(),
    availablePlanes: ['connectors', 'sidecar'],
    scopeAllowedPlanes: ['connectors', 'sidecar'],
    nonDestructiveOnly: false,
    ...overrides,
  })

  it('plans repair drift when drift detected', async () => {
    const input = createInput({
      desiredEffect: {
        actionKey: 'repair_drift',
        payload: {},
      },
    })

    const result = await planner.plan(input)

    expect(result.proposedSteps.length).toBeGreaterThan(0)
    expect(result.proposedSteps.some(s => s.actionKey === 'repair_drift')).toBe(true)
    expect(result.confidence).toBeGreaterThanOrEqual(0.7)
    expect(result.plannerName).toBe('deterministic')
  })

  it('plans intent completion for update actions', async () => {
    const input = createInput({
      desiredEffect: {
        actionKey: 'update_status',
        payload: { status: 'completed' },
      },
    })

    const result = await planner.plan(input)

    expect(result.proposedSteps.length).toBeGreaterThan(0)
    expect(result.proposedSteps.some(s => s.actionKey === 'update_status')).toBe(true)
  })

  it('filters destructive actions when nonDestructiveOnly=true', async () => {
    const input = createInput({
      nonDestructiveOnly: true,
      desiredEffect: {
        actionKey: 'delete_record',
        payload: {},
      },
    })

    const result = await planner.plan(input)

    // Should not include destructive actions
    expect(result.proposedSteps.every(s => !s.actionKey.includes('delete'))).toBe(true)
  })

  it('limits steps to max 30', async () => {
    const input = createInput({
      desiredEffect: {
        actionKey: 'update_status',
        payload: {},
      },
    })

    const result = await planner.plan(input)

    expect(result.proposedSteps.length).toBeLessThanOrEqual(30)
  })

  it('returns observation steps when no specific intent', async () => {
    const input = createInput({
      desiredEffect: undefined,
    })

    const result = await planner.plan(input)

    expect(result.proposedSteps.length).toBeGreaterThan(0)
    expect(result.proposedSteps.some(s => s.actionKey.includes('observe'))).toBe(true)
  })
})
