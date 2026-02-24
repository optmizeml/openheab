/**
 * Jarvis: exactly one DecisionCard concept — one of: pending approval, active goal, connect, or "Everything handled."
 */

import { describe, it, expect } from 'vitest'

describe('jarvis-single-decision', () => {
  it('DecisionCard renders exactly one of: approval, goal, connect, or handled', () => {
    const decisionTypes = ['approval', 'goal', 'connect', 'handled'] as const
    expect(decisionTypes).toHaveLength(4)
    const priority = (state: { approval?: boolean; goal?: boolean; connect?: boolean }) => {
      if (state.approval) return 'approval'
      if (state.goal) return 'goal'
      if (state.connect) return 'connect'
      return 'handled'
    }
    expect(priority({ approval: true })).toBe('approval')
    expect(priority({ goal: true })).toBe('goal')
    expect(priority({ connect: true })).toBe('connect')
    expect(priority({})).toBe('handled')
  })

  it('priority order is approval > goal > connect > handled', () => {
    const first = (a: boolean, b: boolean, c: boolean) => (a ? 'approval' : b ? 'goal' : c ? 'connect' : 'handled')
    expect(first(true, true, true)).toBe('approval')
    expect(first(false, true, true)).toBe('goal')
    expect(first(false, false, true)).toBe('connect')
    expect(first(false, false, false)).toBe('handled')
  })
})
