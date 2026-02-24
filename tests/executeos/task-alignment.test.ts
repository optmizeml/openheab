/**
 * Task alignment: intent vs plan. Ensures wrong-domain plans (e.g. "find a website" -> email)
 * are detected so execution does not run (PLAN_MISMATCH stops execution).
 */

import { describe, it, expect } from 'vitest'
import { checkIntentPlanAlignment, buildExecutionPreviewSummary } from '../../lib/executeos/task-alignment'
import type { ExecutionPlanCanonical } from '../../lib/executeos/types/canonical'

function planWithFirstStep(actionType: string, title?: string, description?: string): ExecutionPlanCanonical {
  return {
    steps: [
      {
        id: '1',
        title: title ?? 'First step',
        description: description ?? '',
        kind: 'external_action',
        risk: 'low',
        requiresApproval: false,
        action: { type: actionType, payload: {} },
      },
    ],
  }
}

describe('Task alignment', () => {
  describe('checkIntentPlanAlignment', () => {
    it('returns aligned when intent and first step domain match (browser)', () => {
      const intent = 'Find a website that sells organic coffee'
      const plan = planWithFirstStep('browser.search', 'Search for organic coffee sites')
      const result = checkIntentPlanAlignment(intent, plan)
      expect(result.aligned).toBe(true)
    })

    it('returns PLAN_MISMATCH when user says find website but plan first step is email', () => {
      const intent = 'Find a website to apply for jobs'
      const plan = planWithFirstStep('email.send', 'Send email to recruiter')
      const result = checkIntentPlanAlignment(intent, plan)
      expect(result.aligned).toBe(false)
      expect(result.reason).toBe('PLAN_MISMATCH')
      expect(result.firstStepSummary).toBeDefined()
      expect(result.suggestion).toBeDefined()
    })

    it('returns PLAN_MISMATCH when user says find website but plan first step is calendar', () => {
      const intent = 'I need to find a website to book a flight'
      const plan = planWithFirstStep('calendar.create', 'Create calendar event')
      const result = checkIntentPlanAlignment(intent, plan)
      expect(result.aligned).toBe(false)
      expect(result.reason).toBe('PLAN_MISMATCH')
    })

    it('returns aligned when intent is email and first step is email', () => {
      const intent = 'Send an email to john@example.com'
      const plan = planWithFirstStep('email.send', 'Send email')
      const result = checkIntentPlanAlignment(intent, plan)
      expect(result.aligned).toBe(true)
    })

    it('returns MISSING_CONTEXT for very short intent', () => {
      const result = checkIntentPlanAlignment('hi', { steps: [{ id: '1', title: 'Step', kind: 'external_action', risk: 'low', requiresApproval: false }] })
      expect(result.aligned).toBe(false)
      expect(result.reason).toBe('MISSING_CONTEXT')
    })

    it('returns AMBIGUOUS_INTENT for very vague short intent', () => {
      const result = checkIntentPlanAlignment('do it', { steps: [{ id: '1', title: 'Do something', kind: 'external_action', risk: 'low', requiresApproval: false }] })
      expect(result.aligned).toBe(false)
      expect(result.reason).toBe('AMBIGUOUS_INTENT')
    })

    it('returns aligned for empty plan steps', () => {
      const result = checkIntentPlanAlignment('Send email', { steps: [] })
      expect(result.aligned).toBe(true)
    })
  })

  describe('PLAN_MISMATCH stops execution contract', () => {
    it('when aligned is false with reason PLAN_MISMATCH, engine must not execute steps', () => {
      const intent = 'Find a website and fill the application form'
      const plan = planWithFirstStep('email.send', 'Send application by email')
      const result = checkIntentPlanAlignment(intent, plan)
      expect(result.aligned).toBe(false)
      expect(result.reason).toBe('PLAN_MISMATCH')
      // Contract: engine checks alignment.aligned and only runs step loop when true.
      // So when this returns false, no step receives execution.
    })
  })

  describe('buildExecutionPreviewSummary', () => {
    it('returns a string describing the step and that user can stop anytime', () => {
      const step = { id: '1', title: 'Send email', description: 'Send to john@example.com', action: { type: 'email.send', payload: {} } }
      const summary = buildExecutionPreviewSummary(step)
      expect(summary).toContain('Send email')
      expect(summary).toMatch(/stop anytime|You can stop anytime/i)
    })

    it('accepts optional app label', () => {
      const step = { id: '1', title: 'Book slot', action: { type: 'calendar.create', payload: {} } }
      const summary = buildExecutionPreviewSummary(step, 'Google Calendar')
      expect(summary).toContain('Google Calendar')
    })
  })
})
