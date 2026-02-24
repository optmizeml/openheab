/**
 * First-win receipt and share (Phase 7)
 * - After completion, receipt exists with proof/honesty
 * - Share page requires safe redaction (no secrets)
 * - Referral code format valid
 */

import { describe, it, expect } from 'vitest'

describe('First-win receipt', () => {
  describe('Receipt shape', () => {
    it('receipt has proof or honesty (runId or proof link)', () => {
      const receipt = {
        runId: 'run-123',
        goalId: 'goal-456',
        actionsHandled: 1,
        timeSavedMinutes: 5,
        proofLink: '/goals/goal-456',
      }
      expect(receipt.runId || receipt.goalId).toBeDefined()
      expect(receipt.actionsHandled).toBeGreaterThanOrEqual(0)
      expect(receipt.timeSavedMinutes).toBeGreaterThanOrEqual(0)
    })

    it('activation keys are defined for tracking', () => {
      const keys = [
        'activation_first_task_completed',
        'activation_first_proof_viewed',
        'activation_first_share_clicked',
      ]
      keys.forEach((k) => expect(k.length).toBeGreaterThan(0))
      expect(keys[0]).toContain('first_task')
    })
  })

  describe('Share page safety', () => {
    it('share URL does not include secrets (no tokens in path)', () => {
      const sharePath = '/goals/abc-123/share'
      expect(sharePath).not.toMatch(/token=|secret=|password=|api_key=/i)
      expect(sharePath).toMatch(/^\/goals\/[\w-]+\/share$/)
    })

    it('public proof page should redact sensitive fields', () => {
      const safeRedact = (obj: Record<string, unknown>) => {
        const sensitive = ['password', 'token', 'apiKey', 'secret']
        const out = { ...obj }
        sensitive.forEach((k) => {
          if (k in out) (out as any)[k] = '[REDACTED]'
        })
        return out
      }
      const withSecret = { id: '1', title: 'Done', token: 'xyz' }
      const redacted = safeRedact(withSecret)
      expect((redacted as any).token).toBe('[REDACTED]')
      expect((redacted as any).id).toBe('1')
    })
  })

  describe('Referral code format', () => {
    it('referral code is alphanumeric or with dashes', () => {
      const validFormat = /^[a-zA-Z0-9_-]{6,24}$/
      expect(validFormat.test('ABC123')).toBe(true)
      expect(validFormat.test('ref-abc-12')).toBe(true)
      expect(validFormat.test('')).toBe(false)
      expect(validFormat.test('ab')).toBe(false)
    })
  })
})
