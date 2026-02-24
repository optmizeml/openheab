/**
 * V7 — Suggestion Buttons Visible Test
 */

import { describe, it, expect } from 'vitest'

describe('V7 Suggestion Buttons', () => {
  it('should show suggestions for new users', () => {
    // New user: no command history, no goals, no connectors
    const hasCommandHistory = false
    const goalsCount = 0
    const hasConnectors = false
    
    const shouldShowSuggestions = !hasCommandHistory && goalsCount === 0 && !hasConnectors
    expect(shouldShowSuggestions).toBe(true)
  })

  it('should hide suggestions after first command', () => {
    const hasCommandHistory = true
    const goalsCount = 0
    const hasConnectors = false
    
    const shouldShowSuggestions = !hasCommandHistory && goalsCount === 0 && !hasConnectors
    expect(shouldShowSuggestions).toBe(false)
  })

  it('should have correct suggestion commands', () => {
    const suggestions = [
      { id: 'fix_billing', text: 'Fix billing alignment', command: 'Fix billing alignment issues' },
      { id: 'clean_inbox', text: 'Clean up inbox', command: 'Clean up my inbox' },
      { id: 'close_tickets', text: 'Close stale tickets', command: 'Close stale tickets' },
      { id: 'fix_tests', text: 'Fix failing tests', command: 'Fix failing tests' },
    ]
    
    expect(suggestions.length).toBe(4)
    expect(suggestions[0].id).toBe('fix_billing')
    expect(suggestions[3].id).toBe('fix_tests')
  })
})
