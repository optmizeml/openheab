/**
 * Clarify flow: question banner + chips that set input only (no submit).
 * CI smoke: reducer shows question; chips are suggestedOptions only (setInput contract).
 */

import { describe, it, expect } from 'vitest'
import { reducer, getInitialUiReducerState } from '@/components/executeos/ui-reducer'

describe('Clarify question smoke', () => {
  it('reducer stores question and suggestedOptions on clarification_requested', () => {
    const state = getInitialUiReducerState()
    const next = reducer(state, {
      kind: 'clarification_requested',
      data: {
        question: 'What would you like me to do?',
        suggestedOptions: ['Find something', 'Draft content', 'Do a task in browser'],
      },
    })
    expect(next.clarification).not.toBeNull()
    expect(next.clarification?.question).toBe('What would you like me to do?')
    expect(next.clarification?.suggestedOptions).toEqual(['Find something', 'Draft content', 'Do a task in browser'])
  })

  it('reducer shows question banner when clarification is set', () => {
    const state = getInitialUiReducerState()
    const withClarify = reducer(state, {
      kind: 'clarification_requested',
      data: { question: 'Which one?', suggestedOptions: ['A', 'B'] },
    })
    expect(withClarify.clarification?.question).toBe('Which one?')
    expect(withClarify.clarification?.suggestedOptions).toHaveLength(2)
  })

  it('chips are suggestedOptions only — contract: setInput, no submit in event', () => {
    const state = getInitialUiReducerState()
    const next = reducer(state, {
      kind: 'clarification_requested',
      data: {
        question: 'Pick one',
        suggestedOptions: ['Option 1', 'Option 2', 'Option 3'],
      },
    })
    expect(next.clarification?.suggestedOptions).toEqual(['Option 1', 'Option 2', 'Option 3'])
    expect(next.clarification?.question).toBe('Pick one')
    // Contract: clarification_requested does not include submitIntent or autoSubmit;
    // UI must use chips to setInput only; user submits manually.
  })

  it('clarification is cleared on intent_receipt (new turn)', () => {
    let state = getInitialUiReducerState()
    state = reducer(state, {
      kind: 'clarification_requested',
      data: { question: 'Clarify?', suggestedOptions: ['X'] },
    })
    expect(state.clarification).not.toBeNull()
    state = reducer(state, { kind: 'intent_receipt', data: { intentText: 'Find jobs', parsedGoal: 'Find jobs' } })
    expect(state.clarification).toBeNull()
  })

  it('clarification is cleared on stop_completed', () => {
    let state = getInitialUiReducerState()
    state = reducer(state, {
      kind: 'clarification_requested',
      data: { question: 'What next?', suggestedOptions: [] },
    })
    expect(state.clarification).not.toBeNull()
    state = reducer(state, { kind: 'stop_completed' })
    expect(state.clarification).toBeNull()
  })
})
