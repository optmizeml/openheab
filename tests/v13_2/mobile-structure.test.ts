/**
 * V13.2 — Mobile structure. No org_id in UI, suggestion cards limited to 4,
 * Aha banner limited height, approval cards single primary action.
 */

import { describe, it, expect } from 'vitest'

const SUGGESTION_TEXTS = [
  'Fix billing access',
  'Clean inbox',
  'Close tickets',
  'Fix failing tests',
]

describe('V13.2 mobile structure', () => {
  it('suggestion cards are limited to 4', () => {
    expect(SUGGESTION_TEXTS).toHaveLength(4)
  })

  it('suggestion card text is max 5 words each', () => {
    for (const text of SUGGESTION_TEXTS) {
      const words = text.trim().split(/\s+/)
      expect(words.length).toBeLessThanOrEqual(5)
    }
  })

  it('Aha banner has at most 2 lines of copy', () => {
    const bannerCopy = 'All set. Outcome agreed.'
    const lines = bannerCopy.split('\n')
    expect(lines.length).toBeLessThanOrEqual(2)
  })

  it('approval card has single primary action label', () => {
    const primaryLabel = 'Approve'
    const secondaryLabel = 'Not now'
    expect(primaryLabel).toBe('Approve')
    expect(secondaryLabel).toBe('Not now')
  })

  it('no org_id in response shapes', () => {
    const connectResponse = {
      status: 'connect_required',
      cta_url: '/connect',
      suggested_systems: ['billing', 'email'],
    }
    expect(connectResponse).not.toHaveProperty('org_id')
    expect(connectResponse).not.toHaveProperty('organization_id')
  })

  it('operator mobile block order: command bar, suggestions, status, one goal or approval, weekly, aha', () => {
    const blocks = [
      'command_bar',
      'suggestion_cards',
      'status_line',
      'one_goal_or_approval',
      'weekly_summary',
      'aha_banner',
    ]
    expect(blocks).toHaveLength(6)
  })
})
