/**
 * ENCOUNTER TRACKING — Tests
 * 
 * Tests for counterparty encounter tracking and readiness scoring.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { deriveCounterpartyFingerprint } from '@/lib/enrollment/encounter-tracking'

describe('Encounter Tracking', () => {
  describe('deriveCounterpartyFingerprint', () => {
    it('should prefer email domain', () => {
      const fingerprint = deriveCounterpartyFingerprint({
        emailDomain: 'example.com',
        referrerDomain: 'other.com',
      })
      expect(fingerprint).toBe('email_domain:example.com')
    })

    it('should fallback to referrer domain', () => {
      const fingerprint = deriveCounterpartyFingerprint({
        referrerDomain: 'example.com',
      })
      expect(fingerprint).toBe('referrer:example.com')
    })

    it('should normalize domain (remove www, lowercase)', () => {
      const fingerprint = deriveCounterpartyFingerprint({
        referrerDomain: 'WWW.EXAMPLE.COM',
      })
      expect(fingerprint).toBe('referrer:example.com')
    })

    it('should hash adapter account id', () => {
      const fingerprint = deriveCounterpartyFingerprint({
        adapterSystemAccountId: 'jira-account-123',
      })
      expect(fingerprint).toMatch(/^adapter:[a-f0-9]{16}$/)
    })

    it('should throw if no source provided', () => {
      expect(() => deriveCounterpartyFingerprint({})).toThrow()
    })
  })
})
