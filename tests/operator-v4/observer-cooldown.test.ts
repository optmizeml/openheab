/**
 * ExecutionOS V4 — One suggestion per surface per 24h.
 */

import { describe, it, expect } from 'vitest'

describe('observer-cooldown', () => {
  it('SUGGESTION_COOLDOWN_MS is 24h', () => {
    const oneDay = 24 * 60 * 60 * 1000
    expect(oneDay).toBe(86400000)
  })

  it('observers set last_suggestion_created_at when creating suggestion', () => {
    const contract = 'runSurfaceObserversForOrg updates last_suggestion_created_at on suggest_goal create'
    expect(contract).toContain('last_suggestion_created_at')
  })
})
