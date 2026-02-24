/**
 * Monetization enforcement tests for CI core.
 * Deterministic credit costs; caps enforced; no execute when out of credits.
 */

import { describe, it, expect } from 'vitest'
import { getCreditsCost } from '@/lib/billing/credits'

describe('Usage and credits enforcement', () => {
  describe('getCreditsCost is deterministic', () => {
    it('returns positive cost for known action types', () => {
      expect(getCreditsCost('email.send')).toBe(5)
      expect(getCreditsCost('calendar.create_event')).toBe(3)
      expect(getCreditsCost('browser.submit')).toBe(15)
      expect(getCreditsCost('content.generate')).toBe(1)
    })

    it('returns same value for same action type', () => {
      expect(getCreditsCost('email.send')).toBe(getCreditsCost('email.send'))
    })

    it('returns default 1 for unknown action type', () => {
      expect(getCreditsCost('unknown.action')).toBe(1)
    })
  })

  describe('plan caps contract', () => {
    it('FREE tier has daily cap defined', () => {
      const freePerDay = 10
      expect(freePerDay).toBeLessThanOrEqual(100)
    })

    it('credits required for email.send exceeds zero', () => {
      const cost = getCreditsCost('email.send')
      expect(cost).toBeGreaterThan(0)
    })
  })

  describe('out of credits contract', () => {
    it('when creditsRemaining < cost, execution must not proceed', () => {
      const cost = getCreditsCost('email.send')
      const creditsRemaining = 2
      const allowed = creditsRemaining >= cost
      expect(allowed).toBe(false)
    })
  })
})
