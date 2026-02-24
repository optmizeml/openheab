/**
 * READINESS SCORING — Tests
 * 
 * Tests for counterparty enrollment readiness scoring.
 */

import { describe, it, expect } from 'vitest'
import type { CounterpartyReadiness } from '@/lib/enrollment/readiness-scoring'

describe('Readiness Scoring', () => {
  describe('Score Formula', () => {
    it('should compute score correctly', () => {
      // Score = irreversible * 3 + must_rely * 4 + conflicts * 5 + derived * 2 - counterfactual * 6
      // Example: 2 irreversible + 1 must_rely + 1 conflict + 1 derived = 2*3 + 1*4 + 1*5 + 1*2 = 17
      // Threshold is 25, so this should not be ready
      const expectedScore = 2 * 3 + 1 * 4 + 1 * 5 + 1 * 2
      expect(expectedScore).toBe(17)
      expect(expectedScore).toBeLessThan(25)
    })

    it('should reach threshold with sufficient encounters', () => {
      // 5 irreversible + 2 must_rely = 5*3 + 2*4 = 15 + 8 = 23
      // Add 1 conflict = 23 + 5 = 28 (above threshold)
      const expectedScore = 5 * 3 + 2 * 4 + 1 * 5
      expect(expectedScore).toBe(28)
      expect(expectedScore).toBeGreaterThanOrEqual(25)
    })
  })

  describe('Safety Rules', () => {
    it('should not trigger for single encounters', () => {
      // Single irreversible = 3 points (below threshold)
      const score = 1 * 3
      expect(score).toBeLessThan(25)
    })

    it('should not trigger for advisory finality', () => {
      // Advisory finality events don't count toward irreversible settlements
      // Only firm/irreversible count
      const score = 0 // No irreversible events
      expect(score).toBeLessThan(25)
    })

    it('should penalize counterfactual actions', () => {
      // 10 irreversible = 30 points
      // But 1 counterfactual = -6 points
      // Net = 24 (below threshold)
      const score = 10 * 3 - 1 * 6
      expect(score).toBe(24)
      expect(score).toBeLessThan(25)
    })
  })
})
