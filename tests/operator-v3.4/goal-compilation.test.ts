/**
 * ExecutionOS v3.4 — Goal compiler determinism. No AI.
 */

import { describe, it, expect } from 'vitest'
import { compileGoal, type CompiledGoal } from '@/lib/goals/goal-compiler'

describe('goal-compilation', () => {
  it('compileGoal is deterministic for billing phrases', () => {
    const a = compileGoal('every paying customer')
    const b = compileGoal('Ensure every paying customer has access')
    expect(a.goal_type).toBe('billing_access')
    expect(b.goal_type).toBe('billing_access')
    expect(a.life_area).toBe('finance')
    expect(a.required_intent_templates).toContain('maintain_billing_alignment')
    expect(a.required_intent_templates).toContain('monitor_subscription_cancellations')
    expect(a.required_intent_templates).toContain('guard_failed_payments_access')
  })

  it('support_resolution for support ticket phrases', () => {
    const c = compileGoal('Handle new support tickets')
    expect(c.goal_type).toBe('support_resolution')
    expect(c.life_area).toBe('support')
    expect(c.required_intent_templates).toContain('complete_support_ticket')
  })

  it('deployment_health for deployment phrases', () => {
    const d = compileGoal('Keep deployments healthy')
    expect(d.goal_type).toBe('deployment_health')
    expect(d.life_area).toBe('work')
  })

  it('lead_response for lead phrases', () => {
    const e = compileGoal('Never miss a high-priority lead')
    expect(e.goal_type).toBe('lead_response')
  })

  it('custom for unknown text', () => {
    const f = compileGoal('Random thing')
    expect(f.goal_type).toBe('custom')
    expect(f.required_intent_templates).toContain('maintain_generic')
  })

  it('trim and lowercase input', () => {
    const g = compileGoal('  EVERY PAYING CUSTOMER  ')
    expect(g.goal_type).toBe('billing_access')
  })
})
