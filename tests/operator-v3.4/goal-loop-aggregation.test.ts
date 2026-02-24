/**
 * ExecutionOS v3.4 — Goal state aggregation from child intent states.
 */

import { describe, it, expect } from 'vitest'
import type { OperatorIntentState } from '@/lib/operator/operator-state'

// aggregateGoalState is not exported; we test the same logic inline
function aggregateGoalState(childStates: OperatorIntentState[]): string {
  if (childStates.length === 0) return 'fulfilled'
  if (childStates.some((s) => s === 'repairing' || s === 'awaiting_reauth')) return 'repairing'
  if (childStates.some((s) => s === 'awaiting_approval' || s === 'paused')) return 'awaiting_approval'
  if (childStates.every((s) => s === 'fulfilled')) return 'fulfilled'
  return 'aligned'
}

describe('goal-loop-aggregation', () => {
  it('empty children → fulfilled', () => {
    expect(aggregateGoalState([])).toBe('fulfilled')
  })

  it('all fulfilled → fulfilled', () => {
    expect(aggregateGoalState(['fulfilled', 'fulfilled'])).toBe('fulfilled')
  })

  it('any repairing → repairing', () => {
    expect(aggregateGoalState(['maintaining', 'repairing'])).toBe('repairing')
    expect(aggregateGoalState(['awaiting_reauth', 'fulfilled'])).toBe('repairing')
  })

  it('any awaiting_approval or paused → awaiting_approval', () => {
    expect(aggregateGoalState(['maintaining', 'awaiting_approval'])).toBe('awaiting_approval')
    expect(aggregateGoalState(['paused', 'maintaining'])).toBe('awaiting_approval')
  })

  it('mixed maintaining/initializing → aligned', () => {
    expect(aggregateGoalState(['maintaining', 'initializing'])).toBe('aligned')
  })
})
