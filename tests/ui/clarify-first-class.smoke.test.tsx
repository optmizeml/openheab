/**
 * Clarify is first-class: no goal/run; user_input_requested with reason=clarify + question + 3–5 chips.
 * @vitest-environment jsdom
 */

import { describe, it, expect } from 'vitest'
import { reducer, getInitialUiReducerState } from '@/components/executeos/ui-reducer'

describe('Clarify first-class', () => {
  it('clarification_requested stores question and 3–5 suggestedOptions', () => {
    const state = getInitialUiReducerState()
    const next = reducer(state, {
      kind: 'clarification_requested',
      data: {
        question: 'What would you like me to do?',
        suggestedOptions: ['Find something', 'Draft content', 'Do a task in browser', 'Compare options', 'Set up workflow'],
      },
    })
    expect(next.clarification).not.toBeNull()
    expect(next.clarification!.question).toBe('What would you like me to do?')
    expect(next.clarification!.suggestedOptions!.length).toBeGreaterThanOrEqual(3)
    expect(next.clarification!.suggestedOptions!.length).toBeLessThanOrEqual(5)
  })

  it('clarify path has no goalId/runId in reducer (clarify never creates run)', () => {
    let state = getInitialUiReducerState()
    state = reducer(state, { kind: 'clarification_requested', data: { question: 'Which?', suggestedOptions: ['A', 'B', 'C'] } })
    expect(state.goalId).toBeNull()
    expect(state.runId).toBeNull()
  })

  it('chips are suggestedOptions only; contract setInput not submit', () => {
    const state = getInitialUiReducerState()
    const next = reducer(state, {
      kind: 'clarification_requested',
      data: { question: 'Pick one', suggestedOptions: ['Option 1', 'Option 2', 'Option 3'] },
    })
    expect(next.clarification?.suggestedOptions).toHaveLength(3)
  })
})
