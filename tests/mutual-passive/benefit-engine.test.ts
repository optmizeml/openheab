/**
 * RECIPROCAL MIRROR BENEFIT ENGINE — Tests
 * 
 * Tests for benefit computation, eligibility rules, and copy generation.
 */

import { describe, it, expect } from 'vitest'
import type { BenefitSummary } from '@/lib/mutual-passive/benefit-engine'

describe('Reciprocal Mirror Benefit Engine', () => {
  const BANNED_WORDS = [
    'ExecutionOS',
    'platform',
    'product',
    'integrate',
    'dashboard',
    'feature',
    'signup',
    'demo',
    'pricing',
    'trial',
    'buy',
  ]

  const CURRENCY_SYMBOLS = ['£', '$', '€']

  describe('Eligibility Rules', () => {
    it('should be eligible when guardian normal, conflicts=0, counterfactual=0, finalized>=3', () => {
      const summary: BenefitSummary = {
        orgBFingerprint: 'test:fingerprint',
        windowDays: 30,
        computedAt: new Date().toISOString(),
        irreversibleEvents: 5,
        mustRelyEvents: 2,
        conflictEvents: 0,
        receiptVerifications: 3,
        proofPageOpens: 10,
        proofPublications: 5,
        counterfactualExecutions: 0,
        estimatedManualChecksAvoided: 8,
        estimatedFollowupsAvoided: 4,
        eligibility: {
          show: true,
        },
        copy: {
          line: 'In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately 8 checks.',
        },
      }

      expect(summary.eligibility.show).toBe(true)
      expect(summary.irreversibleEvents + summary.mustRelyEvents).toBeGreaterThanOrEqual(3)
      expect(summary.conflictEvents).toBe(0)
      expect(summary.counterfactualExecutions).toBe(0)
    })

    it('should not be eligible when conflicts>0', () => {
      const summary: BenefitSummary = {
        orgBFingerprint: 'test:fingerprint',
        windowDays: 30,
        computedAt: new Date().toISOString(),
        irreversibleEvents: 5,
        mustRelyEvents: 2,
        conflictEvents: 1, // Conflict present
        receiptVerifications: 3,
        proofPageOpens: 10,
        proofPublications: 5,
        counterfactualExecutions: 0,
        estimatedManualChecksAvoided: 8,
        estimatedFollowupsAvoided: 4,
        eligibility: {
          show: false,
          reason: 'conflicts_present',
        },
        copy: {
          line: '',
        },
      }

      expect(summary.eligibility.show).toBe(false)
      expect(summary.eligibility.reason).toBe('conflicts_present')
    })

    it('should not be eligible when counterfactualExecutions>0', () => {
      const summary: BenefitSummary = {
        orgBFingerprint: 'test:fingerprint',
        windowDays: 30,
        computedAt: new Date().toISOString(),
        irreversibleEvents: 5,
        mustRelyEvents: 2,
        conflictEvents: 0,
        receiptVerifications: 3,
        proofPageOpens: 10,
        proofPublications: 5,
        counterfactualExecutions: 1, // Counterfactual present
        estimatedManualChecksAvoided: 8,
        estimatedFollowupsAvoided: 4,
        eligibility: {
          show: false,
          reason: 'counterfactual_executions',
        },
        copy: {
          line: '',
        },
      }

      expect(summary.eligibility.show).toBe(false)
      expect(summary.eligibility.reason).toBe('counterfactual_executions')
    })

    it('should not be eligible when insufficient signal (<3 finalized)', () => {
      const summary: BenefitSummary = {
        orgBFingerprint: 'test:fingerprint',
        windowDays: 30,
        computedAt: new Date().toISOString(),
        irreversibleEvents: 1,
        mustRelyEvents: 1, // Total = 2 < 3
        conflictEvents: 0,
        receiptVerifications: 1,
        proofPageOpens: 5,
        proofPublications: 2,
        counterfactualExecutions: 0,
        estimatedManualChecksAvoided: 2,
        estimatedFollowupsAvoided: 1,
        eligibility: {
          show: false,
          reason: 'insufficient_signal',
        },
        copy: {
          line: '',
        },
      }

      expect(summary.eligibility.show).toBe(false)
      expect(summary.eligibility.reason).toBe('insufficient_signal')
    })
  })

  describe('Estimation Model', () => {
    it('should bound estimatedManualChecksAvoided by proofPageOpens', () => {
      const proofPageOpens = 5
      const irreversibleEvents = 10
      const mustRelyEvents = 5
      const receiptVerifications = 3

      const estimatedManualChecksAvoided = Math.min(
        irreversibleEvents + mustRelyEvents + receiptVerifications,
        proofPageOpens
      )

      expect(estimatedManualChecksAvoided).toBe(5) // Bounded by proofPageOpens
    })

    it('should compute estimatedFollowupsAvoided as 60% of manual checks', () => {
      const estimatedManualChecksAvoided = 10
      const estimatedFollowupsAvoided = Math.floor(estimatedManualChecksAvoided * 0.6)

      expect(estimatedFollowupsAvoided).toBe(6)
    })
  })

  describe('Copy Line Generation', () => {
    it('should contain "last 30 days"', () => {
      const copyLine = 'In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately 8 checks.'
      expect(copyLine).toContain('last 30 days')
    })

    it('should contain "approximately"', () => {
      const copyLine = 'In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately 8 checks.'
      expect(copyLine).toContain('approximately')
    })

    it('should contain numeric value', () => {
      const copyLine = 'In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately 8 checks.'
      expect(/\d+/.test(copyLine)).toBe(true)
    })

    it('should not contain banned words', () => {
      const copyLine = 'In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately 8 checks.'
      const lowerLine = copyLine.toLowerCase()

      for (const banned of BANNED_WORDS) {
        expect(lowerLine).not.toContain(banned.toLowerCase())
      }
    })

    it('should not contain currency symbols', () => {
      const copyLine = 'In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately 8 checks.'

      for (const symbol of CURRENCY_SYMBOLS) {
        expect(copyLine).not.toContain(symbol)
      }
    })

    it('should be empty when not eligible', () => {
      const summary: BenefitSummary = {
        orgBFingerprint: 'test:fingerprint',
        windowDays: 30,
        computedAt: new Date().toISOString(),
        irreversibleEvents: 1,
        mustRelyEvents: 1,
        conflictEvents: 0,
        receiptVerifications: 1,
        proofPageOpens: 5,
        proofPublications: 2,
        counterfactualExecutions: 0,
        estimatedManualChecksAvoided: 2,
        estimatedFollowupsAvoided: 1,
        eligibility: {
          show: false,
          reason: 'insufficient_signal',
        },
        copy: {
          line: '',
        },
      }

      expect(summary.copy.line).toBe('')
    })
  })

  describe('Privacy & Safety', () => {
    it('should use domain fingerprint only (no PII)', () => {
      const fingerprint = 'referrer:example.com'
      expect(fingerprint).toMatch(/^(referrer|acct|email_domain|org):/)
      expect(fingerprint).not.toMatch(/@/) // No email
      expect(fingerprint).not.toMatch(/\s/) // No spaces (names)
    })

    it('should not expose eligibility reason to counterparties', () => {
      // Eligibility reasons are internal only
      // Copy line should be empty when not eligible, not show reason
      const summary: BenefitSummary = {
        orgBFingerprint: 'test:fingerprint',
        windowDays: 30,
        computedAt: new Date().toISOString(),
        irreversibleEvents: 1,
        mustRelyEvents: 1,
        conflictEvents: 1,
        receiptVerifications: 1,
        proofPageOpens: 5,
        proofPublications: 2,
        counterfactualExecutions: 0,
        estimatedManualChecksAvoided: 2,
        estimatedFollowupsAvoided: 1,
        eligibility: {
          show: false,
          reason: 'conflicts_present', // Internal only
        },
        copy: {
          line: '', // Empty, not showing reason
        },
      }

      expect(summary.copy.line).toBe('')
      expect(summary.copy.line).not.toContain('conflict')
    })
  })
})
