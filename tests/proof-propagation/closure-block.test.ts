/**
 * CLOSURE BLOCK TESTS — APN v1.1
 */

import { describe, it, expect } from 'vitest'
import {
  renderClosureBlock,
  sanitizeClosureBlock,
  type ClosureBlockInput,
} from '@/lib/proof-propagation/render-closure-block'

describe('Closure Block Renderer', () => {
  const BANNED_WORDS = [
    'executionos',
    'platform',
    'product',
    'integrate',
    'integration',
    'dashboard',
    'feature',
    'pricing',
    'trial',
    'demo',
    'sign up',
    'signup',
    'book',
    'call',
    'sales',
    'customer',
    'upgrade',
  ]

  describe('renderClosureBlock', () => {
    it('should render closure block with all fields', () => {
      const input: ClosureBlockInput = {
        statement: 'This invoice payment is confirmed and cannot be reversed.',
        actionIndicator: 'You may proceed normally.',
        reliance: 'advisory',
        finality: 'firm',
        executionEventId: 'evt_123',
        verifyUrl: 'https://app.executeos.com/verify/event/evt_123',
        receiptHash: 'abc123',
        apnLine: 'In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately 5 checks.',
      }

      const result = renderClosureBlock(input)

      expect(result).toContain('CLOSURE')
      expect(result).toContain(input.statement)
      expect(result).toContain('What you should do:')
      expect(result).toContain(input.actionIndicator)
      expect(result).toContain('Reference: Event evt_123')
      expect(result).toContain('Verify: https://app.executeos.com/verify/event/evt_123')
      expect(result).toContain('Receipt hash: abc123')
      expect(result).toContain(input.apnLine)
    })

    it('should render closure block without receipt hash', () => {
      const input: ClosureBlockInput = {
        statement: 'This subscription is active.',
        actionIndicator: 'No action required.',
        reliance: 'advisory',
        finality: 'irreversible',
        executionEventId: 'evt_456',
        verifyUrl: 'https://app.executeos.com/verify/event/evt_456',
        receiptHash: null,
        apnLine: null,
      }

      const result = renderClosureBlock(input)

      expect(result).not.toContain('Receipt hash:')
      expect(result).not.toContain('Independent re-verification')
    })

    it('should include must_rely extra line when reliance is must_rely', () => {
      const input: ClosureBlockInput = {
        statement: 'This payment is processed.',
        actionIndicator: 'Do not re-verify.',
        reliance: 'must_rely',
        finality: 'irreversible',
        executionEventId: 'evt_789',
        verifyUrl: 'https://app.executeos.com/verify/event/evt_789',
        receiptHash: null,
        apnLine: null,
      }

      const result = renderClosureBlock(input)

      expect(result).toContain('Independent re-verification is unnecessary during the reliance window.')
    })

    it('should not include must_rely line when reliance is not must_rely', () => {
      const input: ClosureBlockInput = {
        statement: 'This payment is processed.',
        actionIndicator: 'You may proceed normally.',
        reliance: 'advisory',
        finality: 'firm',
        executionEventId: 'evt_789',
        verifyUrl: 'https://app.executeos.com/verify/event/evt_789',
        receiptHash: null,
        apnLine: null,
      }

      const result = renderClosureBlock(input)

      expect(result).not.toContain('Independent re-verification')
    })

    it('should be deterministic (same input produces same output)', () => {
      const input: ClosureBlockInput = {
        statement: 'This invoice is settled.',
        actionIndicator: 'No action required.',
        reliance: 'safe_to_rely',
        finality: 'irreversible',
        executionEventId: 'evt_deterministic',
        verifyUrl: 'https://app.executeos.com/verify/event/evt_deterministic',
        receiptHash: 'hash123',
        apnLine: 'In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately 3 checks.',
      }

      const result1 = renderClosureBlock(input)
      const result2 = renderClosureBlock(input)

      expect(result1).toBe(result2)
    })

    it('should have max 7 lines', () => {
      const input: ClosureBlockInput = {
        statement: 'This invoice payment is confirmed.',
        actionIndicator: 'You may proceed normally.',
        reliance: 'advisory',
        finality: 'firm',
        executionEventId: 'evt_test',
        verifyUrl: 'https://app.executeos.com/verify/event/evt_test',
        receiptHash: 'hash123',
        apnLine: 'In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately 5 checks.',
      }

      const result = renderClosureBlock(input)
      const lines = result.split('\n').filter(line => line.trim().length > 0)

      expect(lines.length).toBeLessThanOrEqual(7)
    })
  })

  describe('sanitizeClosureBlock', () => {
    it('should reject banned words', () => {
      for (const banned of BANNED_WORDS) {
        const block = `CLOSURE\nThis is a test with ${banned} in it.`
        const result = sanitizeClosureBlock(block)
        expect(result.ok).toBe(false)
        expect(result.reason).toBe('validation_failed')
      }
    })

    it('should reject PII patterns (email)', () => {
      const block = 'CLOSURE\nContact us at user@example.com'
      const result = sanitizeClosureBlock(block)
      expect(result.ok).toBe(false)
    })

    it('should reject PII patterns (credit card)', () => {
      const block = 'CLOSURE\nCard: 1234-5678-9012-3456'
      const result = sanitizeClosureBlock(block)
      expect(result.ok).toBe(false)
    })

    it('should reject PII patterns (SSN)', () => {
      const block = 'CLOSURE\nSSN: 123-45-6789'
      const result = sanitizeClosureBlock(block)
      expect(result.ok).toBe(false)
    })

    it('should reject PII patterns (currency)', () => {
      const block = 'CLOSURE\nAmount: $100.00'
      const result = sanitizeClosureBlock(block)
      expect(result.ok).toBe(false)
    })

    it('should reject blocks exceeding max length (500 chars)', () => {
      const longBlock = 'CLOSURE\n' + 'x'.repeat(500)
      const result = sanitizeClosureBlock(longBlock)
      expect(result.ok).toBe(false)
    })

    it('should reject blocks exceeding max lines (7)', () => {
      const block = 'CLOSURE\nLine 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7\nLine 8'
      const result = sanitizeClosureBlock(block)
      expect(result.ok).toBe(false)
    })

    it('should accept valid closure block', () => {
      const block = `CLOSURE
This invoice payment is confirmed and cannot be reversed.
What you should do: You may proceed normally.
Reference: Event evt_123
Verify: https://app.executeos.com/verify/event/evt_123
Receipt hash: abc123`
      const result = sanitizeClosureBlock(block)
      expect(result.ok).toBe(true)
    })

    it('should normalize whitespace', () => {
      const block = 'CLOSURE\n  Statement   with   extra   spaces  \n  Action  '
      const result = sanitizeClosureBlock(block)
      // Should not fail due to whitespace
      expect(result.ok).toBe(true)
    })
  })
})
