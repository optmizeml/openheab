/**
 * Plan Validation Tests
 */

import { describe, it, expect } from 'vitest'
import { validateProposedPlan } from '@/lib/agents/validate-proposed-plan'
import type { PlannerOutput } from '@/lib/agents/planner'

describe('Plan Validation', () => {
  const createProposal = (overrides?: Partial<PlannerOutput>): PlannerOutput => ({
    proposedSteps: [
      {
        actionKey: 'read_record',
        payload: {},
        nonDestructiveOnly: true,
      },
    ],
    confidence: 0.8,
    explanation: 'Test plan',
    plannerName: 'deterministic',
    plannerVersion: '1.0.0',
    ...overrides,
  })

  it('validates plan with allowed actions', () => {
    const proposal = createProposal()
    const allowedActions = new Set(['read_record', 'get_record'])

    const result = validateProposedPlan(proposal, allowedActions, false)

    expect(result.valid).toBe(true)
    expect(result.filteredSteps?.length).toBe(1)
  })

  it('rejects plan with disallowed actions', () => {
    const proposal = createProposal({
      proposedSteps: [
        {
          actionKey: 'delete_record',
          payload: {},
          nonDestructiveOnly: false,
        },
      ],
    })
    const allowedActions = new Set(['read_record'])

    const result = validateProposedPlan(proposal, allowedActions, false)

    expect(result.valid).toBe(false)
    expect(result.reason).toContain('disallowed actions')
  })

  it('rejects plan exceeding max steps', () => {
    const proposal = createProposal({
      proposedSteps: Array(31).fill(null).map(() => ({
        actionKey: 'read_record',
        payload: {},
        nonDestructiveOnly: true,
      })),
    })
    const allowedActions = new Set(['read_record'])

    const result = validateProposedPlan(proposal, allowedActions, false)

    expect(result.valid).toBe(false)
    expect(result.reason).toContain('exceeds maximum steps')
  })

  it('filters destructive actions when nonDestructiveOnly=true', () => {
    const proposal = createProposal({
      proposedSteps: [
        {
          actionKey: 'read_record',
          payload: {},
          nonDestructiveOnly: true,
        },
        {
          actionKey: 'delete_record',
          payload: {},
          nonDestructiveOnly: false,
        },
      ],
    })
    const allowedActions = new Set(['read_record', 'delete_record'])

    const result = validateProposedPlan(proposal, allowedActions, true)

    expect(result.valid).toBe(true)
    expect(result.filteredSteps?.length).toBe(1)
    expect(result.filteredSteps?.every(s => s.actionKey === 'read_record')).toBe(true)
  })

  it('rejects plan with always forbidden actions', () => {
    const proposal = createProposal({
      proposedSteps: [
        {
          actionKey: 'delete_all',
          payload: {},
          nonDestructiveOnly: false,
        },
      ],
    })
    const allowedActions = new Set(['delete_all'])

    const result = validateProposedPlan(proposal, allowedActions, false)

    expect(result.valid).toBe(false)
    expect(result.reason).toContain('forbidden actions')
  })
})
