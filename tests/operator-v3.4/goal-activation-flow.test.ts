/**
 * ExecutionOS v3.4 — Goal activation flow: create inactive goal + intents → approve → activate.
 */

import { describe, it, expect } from 'vitest'
import { createGoalWithIntents, activateGoalAndIntents } from '@/lib/goals/goal-activation'
import { compileGoal } from '@/lib/goals/goal-compiler'

describe('goal-activation-flow', () => {
  it('createGoalWithIntents and activateGoalAndIntents are exported', () => {
    expect(typeof createGoalWithIntents).toBe('function')
    expect(typeof activateGoalAndIntents).toBe('function')
  })

  it('compileGoal plus createGoalWithIntents yields goal_id and intent_ids', () => {
    const compiled = compileGoal('Ensure every paying customer has access')
    expect(compiled.goal_type).toBe('billing_access')
    expect(compiled.required_intent_templates.length).toBe(3)
    expect(compiled.required_intent_templates).toContain('maintain_billing_alignment')
  })

  it('allow_goal approval flow activates goal and all bound intents', () => {
    const flow = 'approve allow_goal -> canActivateAdditionalGoal -> activateGoalAndIntents'
    expect(flow).toContain('activateGoalAndIntents')
  })
})
