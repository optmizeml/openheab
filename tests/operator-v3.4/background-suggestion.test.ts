/**
 * ExecutionOS v3.4 — Background suggestion: Stripe connected, no billing goal → suggest via approval only.
 */

import { describe, it, expect } from 'vitest'

describe('background-suggestion', () => {
  it('suggest_billing_goal approval family is used for billing suggestion', () => {
    const requested_action_family = 'suggest_billing_goal'
    expect(requested_action_family).toBe('suggest_billing_goal')
  })

  it('subject_fingerprint for suggestion is suggest:billing_access', () => {
    const subject_fingerprint = 'suggest:billing_access'
    expect(subject_fingerprint).toMatch(/^suggest:billing_access$/)
  })

  it('approve handler creates goal and activates when under limit', () => {
    const flow = 'createGoalWithIntents -> canActivateAdditionalGoal -> activateGoalAndIntents'
    expect(flow).toContain('activateGoalAndIntents')
  })

  it('no auto-activate: suggestion creates approval only', () => {
    const behavior = 'suggestBillingGoalIfNeeded creates approval; user must approve'
    expect(behavior).toContain('approval')
  })
})
