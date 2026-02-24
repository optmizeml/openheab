/**
 * HUMAN-READABLE VERIFICATION — Tests
 * 
 * Ensures verification page is immediately comprehensible to non-technical users.
 */

import { describe, it, expect } from 'vitest'
import {
  renderOperationalStatement,
  deriveCounterpartyAction,
  deriveLiabilityExplanation,
  getProofStrengthLadder,
  type OperationalProofData,
} from '@/lib/verify/render-operational-proof'

// Banned marketing words
const BANNED_WORDS = ['platform', 'product', 'integrate', 'dashboard', 'feature', 'ExecutionOS', 'executionos']

describe('Human-Readable Verification', () => {
  const mockEvent: OperationalProofData['event'] = {
    execution_event_id: 'evt_123',
    organization_id: 'org_123',
    subject_type: 'subscription',
    subject_fingerprint: 'sub_abc',
    event_type: 'cancelled',
    finality_level: 'irreversible',
    confidence: 0.95,
    event_timestamp: '2024-01-01T00:00:00Z',
    evidence_classification: 'operational',
    event_hash: 'hash123',
    chain_proof: {},
    signed_payload: 'sig123',
    retention_guarantee_years: 7,
    reliance_level: 'must_rely',
    reliance_window_expires_at: '2025-01-01T00:00:00Z',
  }

  describe('renderOperationalStatement', () => {
    it('should never contain "ExecutionOS"', () => {
      const data: OperationalProofData = {
        event: mockEvent,
      }
      const statement = renderOperationalStatement(data)
      expect(statement.toLowerCase()).not.toContain('executionos')
      expect(statement.toLowerCase()).not.toContain('execution os')
    })

    it('should be one sentence max', () => {
      const data: OperationalProofData = {
        event: mockEvent,
      }
      const statement = renderOperationalStatement(data)
      const sentences = statement.split(/[.!?]+/).filter((s) => s.trim().length > 0)
      expect(sentences.length).toBeLessThanOrEqual(1)
    })

    it('should include consequence for irreversible', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, finality_level: 'irreversible', event_type: 'cancelled' },
      }
      const statement = renderOperationalStatement(data)
      expect(statement.toLowerCase()).toContain('cannot')
    })

    it('should handle conflict states', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, event_type: 'conflict' },
      }
      const statement = renderOperationalStatement(data)
      expect(statement.toLowerCase()).toContain('disagree')
      expect(statement.toLowerCase()).toContain('proceed')
    })

    it('should use active voice', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, subject_type: 'invoice', event_type: 'paid' },
      }
      const statement = renderOperationalStatement(data)
      // Active voice: "This invoice is settled" not "The invoice was settled by..."
      expect(statement).toMatch(/^This|^The/)
    })

    it('should handle different finality levels', () => {
      const firmData: OperationalProofData = {
        event: { ...mockEvent, finality_level: 'firm' },
      }
      const firmStatement = renderOperationalStatement(firmData)
      expect(firmStatement).toBeTruthy()

      const softData: OperationalProofData = {
        event: { ...mockEvent, finality_level: 'soft' },
      }
      const softStatement = renderOperationalStatement(softData)
      expect(softStatement).toBeTruthy()
    })
  })

  describe('deriveCounterpartyAction', () => {
    it('should return "No action required" for irreversible', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, finality_level: 'irreversible', reliance_level: undefined },
      }
      const action = deriveCounterpartyAction(data)
      expect(action).toBe('No action required.')
    })

    it('should return "You may proceed normally" for firm', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, finality_level: 'firm', reliance_level: undefined },
      }
      const action = deriveCounterpartyAction(data)
      expect(action).toBe('You may proceed normally.')
    })

    it('should return "Wait for confirmation" for soft', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, finality_level: 'soft', reliance_level: undefined },
      }
      const action = deriveCounterpartyAction(data)
      expect(action).toBe('Wait for confirmation.')
    })

    it('should return "Pause processing" for conflict', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, event_type: 'conflict' },
      }
      const action = deriveCounterpartyAction(data)
      expect(action).toBe('Pause processing.')
    })

    it('should return liability warning for must_rely', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, reliance_level: 'must_rely' },
      }
      const action = deriveCounterpartyAction(data)
      expect(action).toContain('Do not re-verify')
      expect(action).toContain('liability')
    })
  })

  describe('deriveLiabilityExplanation', () => {
    it('should explain liability transfer for must_rely', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, reliance_level: 'must_rely' },
      }
      const explanation = deriveLiabilityExplanation(data)
      expect(explanation).toContain('transfers responsibility')
    })

    it('should say verification is optional for safe_to_rely', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, reliance_level: 'safe_to_rely' },
      }
      const explanation = deriveLiabilityExplanation(data)
      expect(explanation).toContain('optional')
    })

    it('should allow independent verification for advisory', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, reliance_level: 'advisory' },
      }
      const explanation = deriveLiabilityExplanation(data)
      expect(explanation).toContain('verify independently')
    })

    it('should never mention coverage amounts', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, reliance_level: 'must_rely' },
      }
      const explanation = deriveLiabilityExplanation(data)
      expect(explanation.toLowerCase()).not.toContain('$')
      expect(explanation.toLowerCase()).not.toContain('amount')
      expect(explanation.toLowerCase()).not.toContain('coverage')
    })
  })

  describe('getProofStrengthLadder', () => {
    it('should show all levels', () => {
      const data: OperationalProofData = {
        event: mockEvent,
      }
      const ladder = getProofStrengthLadder(data)
      expect(ladder).toHaveLength(4)
      expect(ladder[0].name).toBe('Observed')
      expect(ladder[1].name).toBe('Verified')
      expect(ladder[2].name).toBe('Finalized')
      expect(ladder[3].name).toBe('Irreversible')
    })

    it('should mark irreversible as achieved when finality is irreversible', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, finality_level: 'irreversible' },
      }
      const ladder = getProofStrengthLadder(data)
      expect(ladder[3].achieved).toBe(true)
    })

    it('should mark finalized as achieved when finality is firm', () => {
      const data: OperationalProofData = {
        event: { ...mockEvent, finality_level: 'firm' },
      }
      const ladder = getProofStrengthLadder(data)
      expect(ladder[2].achieved).toBe(true)
      expect(ladder[3].achieved).toBe(false)
    })
  })

  describe('No Marketing Language', () => {
    it('should not contain banned words in statements', () => {
      const testCases: Array<{ subject: string; event: string; finality: string }> = [
        { subject: 'subscription', event: 'cancelled', finality: 'irreversible' },
        { subject: 'invoice', event: 'paid', finality: 'irreversible' },
        { subject: 'access', event: 'revoked', finality: 'firm' },
      ]

      for (const testCase of testCases) {
        const data: OperationalProofData = {
          event: {
            ...mockEvent,
            subject_type: testCase.subject,
            event_type: testCase.event,
            finality_level: testCase.finality as any,
          },
        }
        const statement = renderOperationalStatement(data)
        const action = deriveCounterpartyAction(data)
        const liability = deriveLiabilityExplanation(data)

        const allText = `${statement} ${action} ${liability}`.toLowerCase()
        for (const banned of BANNED_WORDS) {
          expect(allText).not.toContain(banned.toLowerCase())
        }
      }
    })
  })
})
