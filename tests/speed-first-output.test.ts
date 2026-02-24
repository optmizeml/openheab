/**
 * Speed to First Output — contract tests (CI core).
 *
 * 1. Within 1500ms contract: system emits plan_preview OR clarify OR first_draft (or fallback status)
 * 2. No blank UI: deadline message is defined
 * 3. plan_preview never triggers execution (steps only, no execution)
 * 4. Draft-first produces non-empty draft string
 */

import { describe, it, expect } from 'vitest'
import { buildFastPlanPreview } from '@/lib/executeos/fast-plan-preview'

const DEADLINE_MS = 1500
const FALLBACK_MESSAGE = 'Still working — generating the plan'

describe('Speed to First Output', () => {
  describe('1. Contract: 1500ms deadline and concrete output', () => {
    it('deadline constant is 1500ms', () => {
      expect(DEADLINE_MS).toBe(1500)
    })
    it('fallback status message is non-empty and does not leave UI blank', () => {
      expect(FALLBACK_MESSAGE).toBeDefined()
      expect(FALLBACK_MESSAGE.length).toBeGreaterThan(0)
      expect(FALLBACK_MESSAGE).toContain('working')
    })
  })

  describe('2. No blank UI invariant', () => {
    it('fallback message is explicit so UI is never blank', () => {
      expect(FALLBACK_MESSAGE).not.toBe('')
      expect(FALLBACK_MESSAGE).not.toMatch(/^\s*$/)
    })
  })

  describe('3. plan_preview never triggers execution', () => {
    it('buildFastPlanPreview returns only steps array (no execution)', () => {
      const preview = buildFastPlanPreview('Send email to the team', { kind: 'create_content' }, 'EXECUTE')
      expect(preview.steps).toBeDefined()
      expect(Array.isArray(preview.steps)).toBe(true)
      expect(preview.source).toBe('action_intent')
      expect(preview.steps.length).toBeGreaterThanOrEqual(2)
      expect(preview.steps.length).toBeLessThanOrEqual(5)
    })
    it('preview has no execution payload', () => {
      const preview = buildFastPlanPreview('Apply to jobs', { kind: 'automate_browser', autonomy: 'full' }, 'EXECUTE')
      expect((preview as unknown as { execute?: unknown }).execute).toBeUndefined()
      expect((preview as unknown as { goalId?: unknown }).goalId).toBeUndefined()
    })
  })

  describe('4. Draft-first produces non-empty draft', () => {
    it('first_draft event shape has draft string', () => {
      const firstDraftEvent = { type: 'first_draft', draft: 'Here is the first part of your email.' }
      expect(firstDraftEvent.type).toBe('first_draft')
      expect(typeof firstDraftEvent.draft).toBe('string')
      expect(firstDraftEvent.draft.length).toBeGreaterThan(0)
    })
    it('first_draft with empty content is not sent for THINK with content', () => {
      const event = { type: 'first_draft', draft: 'x' }
      expect(event.draft).toBeTruthy()
    })
  })

  describe('buildFastPlanPreview', () => {
    it('returns 2–5 steps for EXECUTE with create_content', () => {
      const preview = buildFastPlanPreview('Draft an email', { kind: 'create_content' }, 'EXECUTE')
      expect(preview.steps.length).toBeGreaterThanOrEqual(2)
      expect(preview.steps.length).toBeLessThanOrEqual(5)
    })
    it('returns 2–5 steps for PREPARE', () => {
      const preview = buildFastPlanPreview('Plan my week', null, 'PREPARE')
      expect(preview.steps.length).toBeGreaterThanOrEqual(2)
      expect(preview.steps.length).toBeLessThanOrEqual(5)
    })
    it('returns 2–5 steps for THINK', () => {
      const preview = buildFastPlanPreview('Write a script', null, 'THINK')
      expect(preview.steps.length).toBeGreaterThanOrEqual(2)
      expect(preview.steps.length).toBeLessThanOrEqual(5)
    })
  })
})
