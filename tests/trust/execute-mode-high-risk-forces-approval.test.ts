/**
 * Execute mode: high-risk plans must not auto-run; must emit approval_required.
 * TRUST: planRequiresApproval is enforced in conversation-handler so stream never calls createGoalFromIntent.
 */

import { describe, it, expect } from 'vitest'
import { planRequiresApproval } from '@/lib/executeos/plan-risk'
import type { ExecutionPlanCanonical } from '@/lib/executeos/types/canonical'

describe('Execute mode high-risk forces approval', () => {
  it('planRequiresApproval(execute) returns true for plan with OPEN_WORLD/browser step', () => {
    const plan: ExecutionPlanCanonical = {
      steps: [
        { id: '1', title: 'Open page', description: 'Fill form on website', kind: 'external_action', risk: 'medium', requiresApproval: false, action: { type: 'OPEN_WORLD', payload: {} } },
      ],
    }
    expect(planRequiresApproval(null, plan, 'execute')).toBe(true)
  })

  it('planRequiresApproval(execute) returns true for plan with payment step', () => {
    const plan: ExecutionPlanCanonical = {
      steps: [
        { id: '1', title: 'Charge card', kind: 'external_action', risk: 'high', requiresApproval: false, action: { type: 'stripe.charge', payload: {} } },
      ],
    }
    expect(planRequiresApproval(null, plan, 'execute')).toBe(true)
  })

  it('planRequiresApproval(execute) returns true for plan with irreversible step', () => {
    const plan: ExecutionPlanCanonical = {
      steps: [
        { id: '1', title: 'Delete account', kind: 'external_action', risk: 'high', requiresApproval: false, action: { type: 'irreversible', payload: {} } },
      ],
    }
    expect(planRequiresApproval(null, plan, 'execute')).toBe(true)
  })

  it('planRequiresApproval(execute) returns false for safe plan', () => {
    const plan: ExecutionPlanCanonical = {
      steps: [
        { id: '1', title: 'Draft email', description: 'Generate content', kind: 'cognitive', risk: 'low', requiresApproval: false, action: { type: 'content.generate', payload: {} } },
      ],
    }
    expect(planRequiresApproval(null, plan, 'execute')).toBe(false)
  })

  it('planRequiresApproval(assist) always returns true', () => {
    const plan: ExecutionPlanCanonical = {
      steps: [
        { id: '1', title: 'Draft email', kind: 'cognitive', risk: 'low', requiresApproval: false, action: { type: 'content.generate', payload: {} } },
      ],
    }
    expect(planRequiresApproval(null, plan, 'assist')).toBe(true)
  })

  it('plan with requiredCapabilities OPEN_WORLD requires approval in execute mode', () => {
    const plan = {
      steps: [
        { id: '1', title: 'Fill form', requiredCapabilities: ['OPEN_WORLD'], action: { type: 'OPEN_WORLD', payload: {} } },
      ],
    }
    expect(planRequiresApproval(null, plan as any, 'execute')).toBe(true)
  })
})
