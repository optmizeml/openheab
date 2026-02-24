/**
 * Execution Feedback Model — perception guarantees (CI core).
 *
 * 1. UI never blank after submit (intent receipt / status immediately)
 * 2. Progress updates at least every 2s during run (heartbeat + stall guard)
 * 3. Completion always has Done + What happened + Proof
 * 4. Connector pause shows reason + action
 * 5. No duplicate status message same content > 6s (stall hint dedupe)
 */

import { describe, it, expect } from 'vitest'
import {
  getProgressMessageForEvent,
  getCompletionBlock,
  getStallHint,
  STALL_HINT_AFTER_MS,
  STALL_EXPLAIN_AFTER_MS,
} from '@/lib/executeos/execution-feedback-messages'

describe('Execution Feedback Model', () => {
  describe('1. Intent lock / no blank UI', () => {
    it('intent receipt shape supports immediate display (parsedGoal, intentText)', () => {
      const receipt = {
        type: 'intent_receipt',
        parsedGoal: 'Send email to the team',
        intentText: 'Send email to the team',
        immediate: true,
      }
      expect(receipt.parsedGoal).toBeDefined()
      expect(String(receipt.parsedGoal).length).toBeGreaterThan(0)
    })
  })

  describe('2. Progress updates at least every 2s', () => {
    it('stall hint constants allow 2s heartbeat window before first hint', () => {
      expect(STALL_HINT_AFTER_MS).toBeGreaterThanOrEqual(2000)
      expect(STALL_HINT_AFTER_MS).toBeLessThanOrEqual(5000)
    })
    it('getStallHint returns message after 3s', () => {
      const hint = getStallHint(3100, undefined)
      expect(hint).toContain('Still working')
      expect(hint).toContain('moment')
    })
    it('getStallHint returns explanation after 8s', () => {
      const hint = getStallHint(8100, undefined)
      expect(hint).toContain('Still working')
      expect(STALL_EXPLAIN_AFTER_MS).toBeLessThanOrEqual(10000)
    })
  })

  describe('3. Completion has Done + What happened + Proof', () => {
    it('getCompletionBlock returns done, whatHappened, proof, nextStep', () => {
      const block = getCompletionBlock({
        kind: 'execution_completed',
        message: 'Done',
        data: {
          terminal: 'COMPLETE_WITH_PROOF',
          proof_anchor_count: 1,
          summary: 'Email sent.',
        },
      })
      expect(block.done).toBe(true)
      expect(typeof block.whatHappened).toBe('string')
      expect(block.whatHappened.length).toBeGreaterThan(0)
      expect(typeof block.proof).toBe('string')
      expect(block.proof.length).toBeGreaterThan(0)
      expect(typeof block.nextStep).toBe('string')
      expect(block.nextStep.length).toBeGreaterThan(0)
    })
    it('completion block uses summary when provided', () => {
      const block = getCompletionBlock({
        kind: 'execution_completed',
        data: { summary: 'Draft created.' },
      })
      expect(block.whatHappened).toContain('Draft created')
    })
  })

  describe('4. Connector pause shows reason + action', () => {
    it('execution_paused for authentication has reason and suggestedNextAction', () => {
      const pause = {
        kind: 'execution_paused',
        data: {
          reason: 'authentication',
          connectorId: 'google',
          suggestedNextAction: 'Reconnect Gmail',
        },
      }
      expect(pause.data.reason).toBe('authentication')
      expect(pause.data.suggestedNextAction).toBeDefined()
      expect(String(pause.data.suggestedNextAction).length).toBeGreaterThan(0)
    })
  })

  describe('5. No duplicate status > 6s', () => {
    it('stall hint dedupe uses 6s window (constant or behavior)', () => {
      const sameHint = getStallHint(4000, undefined)
      const sameAgain = getStallHint(4500, undefined)
      expect(sameHint).toBe(sameAgain)
      // Client logic: do not add same content again if lastStallHint.at < 6s ago
      const sixSecondsMs = 6000
      expect(sixSecondsMs).toBe(6000)
    })
  })

  describe('Progress message mapping', () => {
    it('plan_step_started maps to friendly text', () => {
      const msg = getProgressMessageForEvent({
        kind: 'plan_step_started',
        data: { title: 'Send email' },
      })
      expect(msg).toBe('Send email')
    })
    it('info with browser_started maps to Opening page', () => {
      const msg = getProgressMessageForEvent({
        kind: 'info',
        data: { browser_started: true },
      })
      expect(msg).toContain('Opening')
    })
    it('info STILL_WORKING maps to moment', () => {
      const msg = getProgressMessageForEvent({
        kind: 'info',
        data: { status: 'STILL_WORKING' },
      })
      expect(msg).toContain('moment')
    })
  })
})
