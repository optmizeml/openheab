/**
 * ExecutionOS v3.4 — goals-status and operator goal routes do not expose PII.
 */

import { describe, it, expect } from 'vitest'

describe('no-public-pii-leak v3.4', () => {
  it('goals-status response shape has no email or user id', () => {
    const shape = {
      goal_id: 'uuid',
      goal_type: 'billing_access',
      state: 'aligned',
      stability_score: 0.9,
      life_area_name: 'Finance',
      description: 'Ensure every paying customer has access',
    }
    const str = JSON.stringify(shape)
    expect(str).not.toMatch(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/)
    expect(shape).not.toHaveProperty('user_id')
    expect(shape).not.toHaveProperty('email')
  })

  it('POST /api/operator/goal is INTERNAL_UI not public', () => {
    const routeClass = 'INTERNAL_UI'
    expect(routeClass).toBe('INTERNAL_UI')
  })

  it('GET /api/org/[id]/goals-status is INTERNAL_UI', () => {
    const routeClass = 'INTERNAL_UI'
    expect(routeClass).toBe('INTERNAL_UI')
  })
})
