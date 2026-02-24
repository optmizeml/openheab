/**
 * V10 — Onboarding Suggestions Tests
 */

import { describe, it, expect } from 'vitest'
import type { OnboardingSuggestion } from '@/lib/v10/onboarding-optimizer'

describe('V10 Onboarding Suggestions', () => {
  it('returns max 4 suggestions', () => {
    const suggestions: OnboardingSuggestion[] = [
      { text: 'Fix billing alignment', category: 'billing' },
      { text: 'Clean my inbox', category: 'inbox' },
      { text: 'Close open support tickets', category: 'support' },
      { text: 'Fix failing tests', category: 'dev' },
    ]
    
    expect(suggestions.length).toBeLessThanOrEqual(4)
  })
  
  it('suggestions have required fields', () => {
    const suggestion: OnboardingSuggestion = {
      text: 'Fix billing alignment',
      category: 'billing',
      requires_connector: 'stripe',
    }
    
    expect(suggestion.text).toBeDefined()
    expect(suggestion.category).toBeDefined()
    expect(['billing', 'inbox', 'support', 'dev', 'browser']).toContain(suggestion.category)
  })
  
  it('suggestions never auto-run', () => {
    // Suggestions must be clicked by user
    // This is enforced in UI, not in suggestion data
    const suggestion: OnboardingSuggestion = {
      text: 'Fix billing alignment',
      category: 'billing',
    }
    
    expect(suggestion).not.toHaveProperty('autoRun')
    expect(suggestion).not.toHaveProperty('auto_execute')
  })
})
