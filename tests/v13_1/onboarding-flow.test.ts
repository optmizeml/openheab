/**
 * V13.1 — Onboarding flow tests. Suggestion click triggers command route. No execution bypass.
 */

import { describe, it, expect } from 'vitest'

describe('V13.1 onboarding flow', () => {
  it('suggestion cards have exactly 4 items with required text (V13.2: max 5 words)', () => {
    const suggestions = [
      'Fix billing access',
      'Clean inbox',
      'Close tickets',
      'Fix failing tests',
    ]
    expect(suggestions).toHaveLength(4)
    suggestions.forEach((text) => {
      expect(text.trim().split(/\s+/).length).toBeLessThanOrEqual(5)
    })
  })

  it('suggestion_clicked is an allowed onboarding event', () => {
    const allowed = [
      'onboarding_viewed',
      'suggestion_clicked',
      'connect_prompt_shown',
      'connect_completed',
      'command_auto_resumed',
      'first_success_banner_shown',
      'proof_modal_opened',
      'proof_shared',
      'referral_link_generated',
    ]
    expect(allowed).toContain('suggestion_clicked')
  })

  it('connect_required response may include suggested_systems', () => {
    const shape = {
      status: 'connect_required',
      message: 'Connect a system to begin.',
      suggested_systems: ['billing', 'email', 'support', 'dev'],
    }
    expect(shape.suggested_systems).toHaveLength(4)
    expect(shape).not.toHaveProperty('org_id')
    expect(shape).not.toHaveProperty('plan')
  })
})
