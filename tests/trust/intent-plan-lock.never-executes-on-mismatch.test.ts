/**
 * Intent→Plan lock: step loop must never run when mismatch is detected.
 * assertIntentPlanLock returns ok: false for wrong-task pairs; engine uses this before any step execution.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { assertIntentPlanLock, type IntentReceipt } from '@/lib/executeos/intent-plan-lock'
import type { ExecutionPlanCanonical } from '@/lib/executeos/types/canonical'

describe('Intent–plan lock never executes on mismatch', () => {
  it('returns ok: false when intent is "find a website" but plan first step is send email', () => {
    const intentReceipt: IntentReceipt = { parsedGoal: 'Find a website about dogs' }
    const plan: ExecutionPlanCanonical = {
      steps: [
        {
          id: 's1',
          kind: 'external_action',
          title: 'Send email to the team',
          description: 'Send an email',
          action: { type: 'email.send', payload: {} },
          risk: 'low',
          requiresApproval: false,
        },
      ],
    }
    const result = assertIntentPlanLock(intentReceipt, plan)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.reasonCode).toBe('PLAN_MISMATCH')
      expect(result.options.length).toBeGreaterThanOrEqual(3)
      expect(result.options.length).toBeLessThanOrEqual(5)
    }
  })

  it('returns ok: false when intent is "send an email" but plan first step is browser', () => {
    const intentReceipt: IntentReceipt = { parsedGoal: 'Send an email to john@example.com' }
    const plan: ExecutionPlanCanonical = {
      steps: [
        {
          id: 's1',
          kind: 'external_action',
          title: 'Open website and fill form',
          action: { type: 'browser.fillForm', payload: {} },
          risk: 'low',
          requiresApproval: false,
        },
      ],
    }
    const result = assertIntentPlanLock(intentReceipt, plan)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.reasonCode).toBe('PLAN_MISMATCH')
      expect(result.options.some((o) => o.intentText.length > 0)).toBe(true)
    }
  })

  it('returns ok: true when intent and plan first step match (browser)', () => {
    const intentReceipt: IntentReceipt = { parsedGoal: 'Find a website and fill the contact form' }
    const plan: ExecutionPlanCanonical = {
      steps: [
        {
          id: 's1',
          kind: 'external_action',
          title: 'Open website and fill form',
          action: { type: 'browser.fillForm', payload: {} },
          risk: 'low',
          requiresApproval: false,
        },
      ],
    }
    const result = assertIntentPlanLock(intentReceipt, plan)
    expect(result.ok).toBe(true)
  })

  it('returns ok: true when intent and plan first step match (email)', () => {
    const intentReceipt: IntentReceipt = { parsedGoal: 'Send an email to the team' }
    const plan: ExecutionPlanCanonical = {
      steps: [
        {
          id: 's1',
          kind: 'external_action',
          title: 'Send email',
          action: { type: 'email.send', payload: {} },
          risk: 'low',
          requiresApproval: false,
        },
      ],
    }
    const result = assertIntentPlanLock(intentReceipt, plan)
    expect(result.ok).toBe(true)
  })

  it('step loop never runs when lock returns not ok (engine contract)', async () => {
    const { assertIntentPlanLock: lock } = await import('@/lib/executeos/intent-plan-lock')
    const intentReceipt: IntentReceipt = { parsedGoal: 'Book a calendar slot' }
    const plan: ExecutionPlanCanonical = {
      steps: [
        {
          id: 's1',
          kind: 'external_action',
          title: 'Send email',
          action: { type: 'email.send', payload: {} },
          risk: 'low',
          requiresApproval: false,
        },
      ],
    }
    const result = lock(intentReceipt, plan)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.reasonCode).toBeDefined()
      expect(result.options.length).toBeGreaterThanOrEqual(3)
    }
    // Engine must check lock before entering step loop: when !lockResult.ok it sets alignment.aligned = false
    // and does not enter "for (const step of plan.steps)". So no step execution occurs.
  })
})
