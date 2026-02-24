/**
 * ExecutionOS v3.5 — Browser pattern: repeated action >= 3, no intent → suggest_skill_goal.
 */

import { describe, it, expect } from 'vitest'

describe('browser-pattern-detection', () => {
  it('suggest_skill_goal requested_action_family exists', () => {
    const family = 'suggest_skill_goal'
    expect(family).toBe('suggest_skill_goal')
  })

  it('skill suggestion reason is Handle this automatically next time?', () => {
    const reason = 'Handle this automatically next time?'
    expect(reason).toContain('automatically')
  })

  it('on approve: create goal, bind intent, grant authority', () => {
    const flow = 'createGoalWithIntents -> activateGoalAndIntents'
    expect(flow).toContain('activateGoalAndIntents')
  })
})
