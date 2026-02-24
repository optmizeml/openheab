/**
 * Auto-clarify on PLAN_MISMATCH / AMBIGUOUS: clarification options are generated,
 * and options set intent for resume without user typing.
 */

import { describe, it, expect } from 'vitest'
import {
  checkIntentPlanAlignment,
  buildClarificationOptions,
  type TaskAlignmentResult,
} from '@/lib/executeos/task-alignment'
import type { ExecutionPlanCanonical } from '@/lib/executeos/types/canonical'

describe('Auto-clarify on mismatch', () => {
  it('PLAN_MISMATCH produces 2-3 clarification options', () => {
    const intent = 'Find a website about dogs'
    const plan: ExecutionPlanCanonical = {
      steps: [
        {
          id: 's1',
          kind: 'external_action',
          title: 'Send email',
          description: 'Send an email to the team',
          action: { type: 'email.send', payload: {} },
          risk: 'low',
          requiresApproval: false,
        },
      ],
    }
    const alignment = checkIntentPlanAlignment(intent, plan)
    expect(alignment.aligned).toBe(false)
    expect(alignment.reason).toBe('PLAN_MISMATCH')
    const options = buildClarificationOptions(alignment, intent)
    expect(options.length).toBeGreaterThanOrEqual(2)
    expect(options.some((o) => o.id === 'use_plan' || o.label.toLowerCase().includes('plan'))).toBe(true)
    expect(options.some((o) => o.intentText.length > 0)).toBe(true)
  })

  it('AMBIGUOUS_INTENT produces content/actions/research options', () => {
    const alignment: TaskAlignmentResult = {
      aligned: false,
      reason: 'AMBIGUOUS_INTENT',
      suggestion: 'Can you be more specific?',
    }
    const options = buildClarificationOptions(alignment, 'do it')
    expect(options.length).toBeGreaterThanOrEqual(2)
    expect(options.some((o) => o.label.toLowerCase().includes('content'))).toBe(true)
    expect(options.some((o) => o.intentText.length > 0)).toBe(true)
  })

  it('options set intent (no typing): intentText is non-empty for replay', () => {
    const alignment: TaskAlignmentResult = {
      aligned: false,
      reason: 'PLAN_MISMATCH',
      firstStepSummary: 'Send an email to the team',
      suggestion: 'Is that what you meant?',
    }
    const options = buildClarificationOptions(alignment, 'find a website')
    const withIntent = options.filter((o) => o.intentText.length > 0)
    expect(withIntent.length).toBeGreaterThanOrEqual(1)
  })
})
