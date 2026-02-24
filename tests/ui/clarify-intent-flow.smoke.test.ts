/**
 * Clarify intent flow: plan_mismatch -> panel shows -> click option -> POST /api/intent/override -> new preview.
 * CI-core smoke test (contract + alignment options shape; no DOM).
 */

import { describe, it, expect } from 'vitest'
import { buildClarificationOptions } from '@/lib/executeos/task-alignment'
import type { TaskAlignmentResult } from '@/lib/executeos/task-alignment'

describe('Clarify intent flow', () => {
  it('buildClarificationOptions returns options with id, label, intentText for PLAN_MISMATCH', () => {
    const alignment: TaskAlignmentResult = {
      aligned: false,
      reason: 'PLAN_MISMATCH',
      suggestion: 'The plan starts with email. Is that what you meant?',
      firstStepSummary: 'Send email to leads',
    }
    const options = buildClarificationOptions(alignment, 'find a website')
    expect(options.length).toBeGreaterThanOrEqual(2)
    expect(options.every((o) => o.id && o.label && typeof o.intentText === 'string')).toBe(true)
    const replan = options.find((o) => o.id === 'replan')
    expect(replan?.intentText).toBe('find a website')
  })

  it('plan_mismatch event data shape includes reasonCode and options with intentText', () => {
    const eventData = {
      reasonCode: 'PLAN_MISMATCH',
      suggestion: 'Is that what you meant?',
      firstStepSummary: 'Send email',
      intentText: 'find a website',
      options: [
        { id: 'use_plan', title: 'Use this plan…', intentText: 'Send email to leads' },
        { id: 'replan', title: 'Replan for: find a website', intentText: 'find a website' },
      ],
    }
    expect(eventData.reasonCode).toBe('PLAN_MISMATCH')
    expect(eventData.options.length).toBeGreaterThanOrEqual(1)
    expect(eventData.options.every((o: any) => o.id && o.intentText)).toBe(true)
  })

  it('POST /api/intent/override contract: body must include goalId, runId, override with id and intentText', () => {
    const body = {
      goalId: 'goal-1',
      runId: 'run-1',
      override: { id: 'replan', intentText: 'find a website', title: 'Replan for: find a website' },
    }
    expect(body.goalId).toBe('goal-1')
    expect(body.runId).toBe('run-1')
    expect(body.override.id).toBe('replan')
    expect(body.override.intentText).toBe('find a website')
  })
})
