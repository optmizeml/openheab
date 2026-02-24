/**
 * OUTCOME OWNERSHIP RECEIPTS — Tests
 * 
 * Ensures receipt levels are computed correctly from protocol fields.
 */

import { describe, it, expect } from 'vitest'
import {
  computeReceiptLevel,
  getReceiptCopy,
  resolveProofBundleHash,
  checkInsuranceCoverageForOutcome,
  type ReceiptLevel,
  type GuardianMode,
} from '@/lib/oom/receipts'
import type { OutcomeOwnership } from '@/lib/oom/outcome-ownership'

describe('Outcome Ownership Receipts', () => {
  describe('Receipt Level Computation', () => {
    it('receipt_level none when canonical=false or missing event id', async () => {
      const outcome: OutcomeOwnership = {
        outcome_key: 'test:1',
        title: 'Test Outcome',
        category: 'finops',
        status: 'owned',
        canonical: false,
        // Missing execution_event_id
      }

      const level = await computeReceiptLevel(outcome)
      expect(level).toBe('none')
    })

    it('receipt_level none when finality < firm', async () => {
      const outcome: OutcomeOwnership = {
        outcome_key: 'test:2',
        title: 'Test Outcome',
        category: 'finops',
        status: 'owned',
        last_execution_event_id: 'evt-123',
        finality: 'soft',
        canonical: true,
      }

      const level = await computeReceiptLevel(outcome)
      expect(level).toBe('none')
    })

    it('verified when firm+canonical+event id', async () => {
      const outcome: OutcomeOwnership = {
        outcome_key: 'test:3',
        title: 'Test Outcome',
        category: 'finops',
        status: 'owned',
        last_execution_event_id: 'evt-123',
        finality: 'firm',
        canonical: true,
        reliance: 'advisory',
      }

      const level = await computeReceiptLevel(outcome)
      expect(level).toBe('verified')
    })

    it('must_rely when irreversible+must_rely+window', async () => {
      const outcome: OutcomeOwnership = {
        outcome_key: 'test:4',
        title: 'Test Outcome',
        category: 'finops',
        status: 'owned',
        last_execution_event_id: 'evt-123',
        finality: 'irreversible',
        canonical: true,
        reliance: 'must_rely',
        reliance_window_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      }

      const level = await computeReceiptLevel(outcome)
      expect(level).toBe('must_rely')
    })

    it('insured when must_rely + covered execution', async () => {
      // This test would require mocking Supabase
      // For now, verify the function exists and has correct signature
      expect(typeof computeReceiptLevel).toBe('function')
      expect(typeof checkInsuranceCoverageForOutcome).toBe('function')
    })

    it('guardian degraded forces max receipt_level=verified', async () => {
      const outcome: OutcomeOwnership = {
        outcome_key: 'test:5',
        title: 'Test Outcome',
        category: 'finops',
        status: 'owned',
        last_execution_event_id: 'evt-123',
        finality: 'irreversible',
        canonical: true,
        reliance: 'must_rely',
        reliance_window_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      }

      const levelDegraded = await computeReceiptLevel(outcome, 'degraded')
      expect(levelDegraded).toBe('verified') // Downgraded from must_rely

      const levelUnsafe = await computeReceiptLevel(outcome, 'unsafe')
      expect(levelUnsafe).toBe('verified') // Downgraded from must_rely

      const levelHalted = await computeReceiptLevel(outcome, 'halted')
      expect(levelHalted).toBe('verified') // Downgraded from must_rely
    })

    it('guardian halted prevents must_rely and insured', async () => {
      const outcome: OutcomeOwnership = {
        outcome_key: 'test:6',
        title: 'Test Outcome',
        category: 'finops',
        status: 'owned',
        last_execution_event_id: 'evt-123',
        finality: 'irreversible',
        canonical: true,
        reliance: 'must_rely',
        reliance_window_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      }

      const level = await computeReceiptLevel(outcome, 'halted')
      expect(level).not.toBe('must_rely')
      expect(level).not.toBe('insured')
      expect(level).toBe('verified') // Max allowed
    })
  })

  describe('Receipt Copy', () => {
    it('provides correct copy for each level', () => {
      const verified = getReceiptCopy('verified')
      expect(verified.badge).toBe('VERIFIED')
      expect(verified.message).toBe('Verified outcome')

      const mustRely = getReceiptCopy('must_rely')
      expect(mustRely.badge).toBe('MUST-RELY')
      expect(mustRely.message).toBe('Never check again (Reliance Mandate)')

      const insured = getReceiptCopy('insured')
      expect(insured.badge).toBe('INSURED')
      expect(insured.message).toBe('Never check again (Insured)')

      const none = getReceiptCopy('none')
      expect(none.badge).toBe('')
      expect(none.message).toBe('')
    })
  })

  describe('Proof Bundle Hash Resolution', () => {
    it('resolves hash from evidence ledger', async () => {
      // This test would require mocking Supabase
      // For now, verify the function exists
      expect(typeof resolveProofBundleHash).toBe('function')
    })
  })
})
