/**
 * ExecutionOS v3.4 — Intent templates per goal type. Fixed child templates, no AI.
 */

import { describe, it, expect } from 'vitest'
import {
  getIntentTemplatesForGoalType,
  getIntentTemplate,
  type GoalType,
} from '@/lib/goals/intent-templates'

describe('goal-intent-binding', () => {
  it('billing_access has three templates', () => {
    const templates = getIntentTemplatesForGoalType('billing_access' as GoalType)
    expect(templates.length).toBe(3)
    const ids = templates.map((t) => t.template_id)
    expect(ids).toContain('maintain_billing_alignment')
    expect(ids).toContain('monitor_subscription_cancellations')
    expect(ids).toContain('guard_failed_payments_access')
  })

  it('getIntentTemplate returns template by id', () => {
    const t = getIntentTemplate('billing_access' as GoalType, 'maintain_billing_alignment')
    expect(t).toBeDefined()
    expect(t?.template_id).toBe('maintain_billing_alignment')
    expect(t?.subject_type).toBeDefined()
    expect(t?.intent_type).toBeDefined()
  })

  it('support_resolution has expected templates', () => {
    const templates = getIntentTemplatesForGoalType('support_resolution' as GoalType)
    expect(templates.some((t) => t.template_id === 'complete_support_ticket')).toBe(true)
  })

  it('custom has generic template', () => {
    const templates = getIntentTemplatesForGoalType('custom' as GoalType)
    expect(templates.some((t) => t.template_id === 'maintain_generic')).toBe(true)
  })
})
