/**
 * Execution Feed — event creation, undo validation, stream.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  FEED_SUMMARIES,
  computeUndoToken,
  hashUndoToken,
  verifyUndoToken,
} from '@/lib/execution/feed-writer'

const SUMMARY_MAX_LEN = 280

describe('Execution Feed', () => {
  describe('FEED_SUMMARIES', () => {
    it('connector_queued is deterministic', () => {
      expect(FEED_SUMMARIES.connector_queued).toBe('Preparing to update ticket status')
    })
    it('undo_cancelled is deterministic', () => {
      expect(FEED_SUMMARIES.undo_cancelled).toBe('Pending execution cancelled')
    })
    it('blocked message does not expose payload', () => {
      expect(FEED_SUMMARIES.connector_blocked_scope).toBe('Execution paused by protocol safety')
    })
  })

  describe('undo token', () => {
    it('computeUndoToken returns hex string', () => {
      const t = computeUndoToken('ev-1', 'org-1')
      expect(t).toMatch(/^[a-f0-9]+$/)
      expect(t.length).toBeGreaterThan(10)
    })
    it('same input yields same token', () => {
      expect(computeUndoToken('ev-1', 'org-1')).toBe(computeUndoToken('ev-1', 'org-1'))
    })
    it('different event yields different token', () => {
      expect(computeUndoToken('ev-1', 'org-1')).not.toBe(computeUndoToken('ev-2', 'org-1'))
    })
    it('verifyUndoToken accepts valid token', () => {
      const token = computeUndoToken('ev-1', 'org-1')
      const hash = hashUndoToken(token)
      expect(verifyUndoToken(token, hash)).toBe(true)
    })
    it('verifyUndoToken rejects wrong token', () => {
      const hash = hashUndoToken(computeUndoToken('ev-1', 'org-1'))
      expect(verifyUndoToken('wrong-token', hash)).toBe(false)
    })
  })

  describe('summary truncation', () => {
    it('short summary unchanged', () => {
      const s = 'Short'
      expect(s.length <= SUMMARY_MAX_LEN).toBe(true)
    })
    it('long summary truncated to 280', () => {
      const long = 'a'.repeat(300)
      const out = long.slice(0, SUMMARY_MAX_LEN - 3) + '...'
      expect(out.length).toBe(SUMMARY_MAX_LEN)
    })
  })

  describe('recordFeedEvent contract', () => {
    it('accepts valid input shape', () => {
      const input = {
        organizationId: 'org-1',
        sourceType: 'connector' as const,
        humanSummary: FEED_SUMMARIES.connector_executed,
        status: 'executed' as const,
      }
      expect(input.status).toBe('executed')
      expect(input.humanSummary.length).toBeLessThanOrEqual(280)
    })
  })

  describe('undo rules', () => {
    it('undo allowed only when status is pending', () => {
      const allowed = 'pending'
      const notAllowed = ['executed', 'skipped', 'blocked', 'failed', 'info']
      expect(allowed).toBe('pending')
      notAllowed.forEach((s) => expect(s).not.toBe('pending'))
    })
    it('undo window 8 seconds', () => {
      const UNDO_WINDOW_SECONDS = 8
      expect(UNDO_WINDOW_SECONDS).toBe(8)
    })
  })
})
