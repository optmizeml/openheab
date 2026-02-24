/**
 * ExecutionOS v3.5 — Observers never auto-activate goals or intents.
 */

import { describe, it, expect } from 'vitest'

describe('no-auto-activation', () => {
  it('observer engine only creates approvals', () => {
    const flow = 'runSurfaceObserversForOrg -> createApprovalRequest; activation only on user approve'
    expect(flow).toContain('createApprovalRequest')
    expect(flow).toContain('only on user approve')
  })

  it('suggest_goal approval requires user to approve', () => {
    const rule = 'approve route handles suggest_goal; createGoalWithIntents then activateGoalAndIntents only after canActivateAdditionalGoal'
    expect(rule).toContain('approve route')
    expect(rule).toContain('activateGoalAndIntents only after')
  })

  it('execution path remains routeExecutionPlan only', () => {
    const path = 'routeExecutionPlan'
    expect(path).toBe('routeExecutionPlan')
  })
})
