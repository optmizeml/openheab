/**
 * Action selector is mandatory and deterministic: every user message flows intent -> action_selected -> (clarify | plan | approval | execute).
 * Never undefined; never random; clarify never creates goal/run.
 */

import { describe, it, expect } from 'vitest'
import { selectActionFromIntent } from '@/lib/executeos/action-selector'
import { buildPlanFromAction } from '@/lib/executeos/action-to-plan'

describe('Action selector always deterministic', () => {
  it('every call returns a defined SelectedAction (never undefined)', async () => {
    const r1 = await selectActionFromIntent({}, '', {})
    const r2 = await selectActionFromIntent({ parsedGoal: 'find jobs' }, 'find jobs', {})
    const r3 = await selectActionFromIntent({ parsedGoal: 'apply to job' }, 'apply to job', {})
    expect(r1).toBeDefined()
    expect(r2).toBeDefined()
    expect(r3).toBeDefined()
    expect(r1.kind).toBeTruthy()
    expect(r2.kind).toBeTruthy()
    expect(r3.kind).toBeTruthy()
  })

  it('clarify path never produces a plan (buildPlanFromAction returns null)', () => {
    const directive = buildPlanFromAction(
      { kind: 'clarify', question: 'What would you like me to do?' },
      { parsedGoal: 'something' }
    )
    expect(directive).toBeNull()
  })

  it('same input produces same action kind (deterministic)', async () => {
    const a1 = await selectActionFromIntent({ parsedGoal: 'write email' }, 'write email', {})
    const a2 = await selectActionFromIntent({ parsedGoal: 'write email' }, 'write email', {})
    expect(a1.kind).toBe(a2.kind)
  })

  it('empty or minimal text yields clarify', async () => {
    const a1 = await selectActionFromIntent({}, '', {})
    const a2 = await selectActionFromIntent({ parsedGoal: 'x' }, 'x', {})
    expect(a1.kind).toBe('clarify')
    expect(a2.kind).toBe('clarify')
  })

  it('intent -> action_selected -> clarify does not create goal/run (clarify has no plan)', () => {
    const action = { kind: 'clarify' as const, question: 'Which one?' }
    const plan = buildPlanFromAction(action, { parsedGoal: 'do it' })
    expect(plan).toBeNull()
  })
})
