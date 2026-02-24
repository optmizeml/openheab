/**
 * Action Selector behavior: converts vague human requests into concrete SelectedAction.
 * Execution must never start for clarify.
 */

import { describe, it, expect } from 'vitest'
import { selectActionFromIntent, type SelectedAction } from '@/lib/executeos/action-selector'
import { buildPlanFromAction } from '@/lib/executeos/action-to-plan'

describe('Action Selector behavior', () => {
  it('"find me a job site" → research', async () => {
    const action = await selectActionFromIntent(
      { parsedGoal: 'find me a job site', domain: 'other' },
      'find me a job site',
      {}
    )
    expect(action.kind).toBe('research')
    if (action.kind === 'research') {
      expect(['quick', 'deep']).toContain(action.depth)
    }
  })

  it('"apply to this job" → automate_browser assisted', async () => {
    const action = await selectActionFromIntent(
      { parsedGoal: 'apply to this job', domain: 'other' },
      'apply to this job',
      {}
    )
    expect(action.kind).toBe('automate_browser')
    if (action.kind === 'automate_browser') {
      expect(action.autonomy).toBe('assisted')
    }
  })

  it('"write email" → create_content', async () => {
    const action = await selectActionFromIntent(
      { parsedGoal: 'write email', domain: 'content' },
      'write email',
      {}
    )
    expect(action.kind).toBe('create_content')
  })

  it('"what should I do" → recommend_options', async () => {
    const action = await selectActionFromIntent(
      { parsedGoal: 'what should I do', domain: 'other' },
      'what should I do',
      {}
    )
    expect(action.kind).toBe('recommend_options')
  })

  it('"do something" → clarify', async () => {
    const action = await selectActionFromIntent(
      { parsedGoal: 'do something', domain: 'other' },
      'do something',
      {}
    )
    expect(action.kind).toBe('clarify')
    if (action.kind === 'clarify') {
      expect(typeof action.question).toBe('string')
      expect(action.question.length).toBeGreaterThan(0)
    }
  })

  it('never returns undefined', async () => {
    const action = await selectActionFromIntent({}, '', {})
    expect(action).toBeDefined()
    expect(action.kind).toBe('clarify')
  })

  it('clarify → buildPlanFromAction returns null (no plan, emit NEEDS_USER_INPUT)', () => {
    const directive = buildPlanFromAction(
      { kind: 'clarify', question: 'What would you like me to do?' },
      { parsedGoal: 'do it' }
    )
    expect(directive).toBeNull()
  })

  it('research → buildPlanFromAction returns directive with intentForPlanner', () => {
    const directive = buildPlanFromAction(
      { kind: 'research', depth: 'quick' },
      { parsedGoal: 'find job sites' }
    )
    expect(directive).not.toBeNull()
    expect(directive!.intentForPlanner).toContain('RESEARCH')
    expect(directive!.intentForPlanner).toContain('find job sites')
  })

  it('automate_browser → buildPlanFromAction returns directive with BROWSER', () => {
    const directive = buildPlanFromAction(
      { kind: 'automate_browser', autonomy: 'assisted' },
      { parsedGoal: 'apply to job' }
    )
    expect(directive).not.toBeNull()
    expect(directive!.intentForPlanner).toContain('BROWSER')
  })

  it('execution must never start for clarify: buildPlanFromAction(null path)', () => {
    const clarifyAction: SelectedAction = { kind: 'clarify', question: 'Clarify?' }
    const plan = buildPlanFromAction(clarifyAction, { parsedGoal: 'x' })
    expect(plan).toBeNull()
  })
})
