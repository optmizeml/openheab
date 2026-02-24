/**
 * Responsibility Confirmation Model — tests (CI).
 *
 * 1. Every execution_completed produces confirmation text
 * 2. Confirmation contains final-world-state phrase
 * 3. Failed runs never produce Handled ✔
 * 4. Proof still displayed separately
 * 5. Confirmation never contains forbidden words
 */

import { describe, it, expect } from 'vitest'
import {
  getResponsibilityConfirmation,
  confirmationContainsForbidden,
} from '@/lib/executeos/responsibility-confirmation'

describe('Responsibility Confirmation Model', () => {
  describe('1. execution_completed produces confirmation text', () => {
    it('returns confirmation with headline and confirmation string for COMPLETE_WITH_PROOF', () => {
      const conf = getResponsibilityConfirmation({
        kind: 'execution_completed',
        data: {
          terminal: 'COMPLETE_WITH_PROOF',
          proof_anchor_count: 1,
          summary: 'Email sent to team.',
        },
      })
      expect(conf.headline).toBeDefined()
      expect(conf.headline.length).toBeGreaterThan(0)
      expect(conf.confirmation).toBeDefined()
      expect(conf.confirmation.length).toBeGreaterThan(0)
      expect(conf.nextStep).toBeDefined()
    })
  })

  describe('2. Confirmation contains final-world-state phrase', () => {
    it('confirmation includes taken-care / result phrasing', () => {
      const conf = getResponsibilityConfirmation({
        kind: 'execution_completed',
        data: {
          terminal: 'COMPLETE_WITH_PROOF',
          proof_anchor_count: 1,
          summary: 'Draft created.',
        },
      })
      expect(conf.handled).toBe(true)
      const lower = conf.confirmation.toLowerCase()
      expect(
        lower.includes("i've taken care") ||
          lower.includes('taken care') ||
          lower.includes('result') ||
          lower.includes('you don\'t need to worry') ||
          lower.includes('all set')
      ).toBe(true)
    })
  })

  describe('3. Failed runs never produce Handled ✔', () => {
    it('FAILED terminal has handled false and recovery headline', () => {
      const conf = getResponsibilityConfirmation({
        kind: 'execution_completed',
        data: { terminal: 'FAILED' },
      })
      expect(conf.handled).toBe(false)
      expect(conf.headline).not.toContain('Handled')
      expect(conf.headline).toContain("wasn't able to fully finish")
    })
    it('NEEDS_YOU terminal has handled false', () => {
      const conf = getResponsibilityConfirmation({
        kind: 'execution_completed',
        data: { terminal: 'NEEDS_YOU' },
      })
      expect(conf.handled).toBe(false)
      expect(conf.headline).not.toContain('Handled.')
    })
    it('COMPLETE_WITH_PROOF with proof count has handled true', () => {
      const conf = getResponsibilityConfirmation({
        kind: 'execution_completed',
        data: { terminal: 'COMPLETE_WITH_PROOF', proof_anchor_count: 1 },
      })
      expect(conf.handled).toBe(true)
      expect(conf.headline).toBe('Handled.')
    })
  })

  describe('4. Proof still displayed separately', () => {
    it('proofSection is non-empty and distinct from confirmation', () => {
      const conf = getResponsibilityConfirmation({
        kind: 'execution_completed',
        data: {
          terminal: 'COMPLETE_WITH_PROOF',
          proof_anchor_count: 2,
          summary: 'Done.',
        },
      })
      expect(conf.proofSection).toBeDefined()
      expect(conf.proofSection.length).toBeGreaterThan(0)
      expect(conf.confirmation).not.toContain('proof anchor')
    })
  })

  describe('5. Confirmation never contains forbidden words', () => {
    it('forbidden phrase "completed" is stripped', () => {
      expect(confirmationContainsForbidden('The task was completed.')).toBe(true)
    })
    it('getResponsibilityConfirmation output does not contain completed or task finished', () => {
      const conf = getResponsibilityConfirmation({
        kind: 'execution_completed',
        data: {
          terminal: 'COMPLETE_WITH_PROOF',
          proof_anchor_count: 1,
          summary: 'Task completed successfully.',
        },
      })
      const combined = `${conf.headline} ${conf.confirmation} ${conf.nextStep}`.toLowerCase()
      expect(combined).not.toMatch(/\bcompleted\b/)
      expect(combined).not.toMatch(/task finished/)
    })
  })
})
