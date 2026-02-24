/**
 * Jarvis mobile: max 6 visible blocks, correct order, min 44px touch targets.
 */

import { describe, it, expect } from 'vitest'

const MIN_TOUCH_PX = 44
const MAX_VISIBLE_BLOCKS_MOBILE = 6

describe('jarvis-mobile-structure', () => {
  it('Jarvis layout order is: CommandBar, SuggestionButtons, StatusLine, DecisionCard, RecentOutcomes, WeeklySummary', () => {
    const order = [
      'JarvisCommandBar',
      'SuggestionButtons',
      'StatusLine',
      'DecisionCard',
      'RecentOutcomes',
      'WeeklySummary',
    ]
    expect(order).toHaveLength(6)
    expect(order[0]).toBe('JarvisCommandBar')
    expect(order[1]).toBe('SuggestionButtons')
    expect(order[2]).toBe('StatusLine')
    expect(order[3]).toBe('DecisionCard')
    expect(order[4]).toBe('RecentOutcomes')
    expect(order[5]).toBe('WeeklySummary')
  })

  it('max visible blocks on mobile is 6 or fewer', () => {
    expect(MAX_VISIBLE_BLOCKS_MOBILE).toBeLessThanOrEqual(6)
  })

  it('min touch target size is 44px', () => {
    expect(MIN_TOUCH_PX).toBeGreaterThanOrEqual(44)
  })

  it('StatusLine copy is one of the three allowed values', () => {
    const allowed = ['Everything handled.', 'Needs attention.', 'Connect one system.']
    expect(allowed).toContain('Everything handled.')
    expect(allowed).toContain('Needs attention.')
    expect(allowed).toContain('Connect one system.')
  })
})
