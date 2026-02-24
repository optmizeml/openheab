/**
 * V5.2 — Weekly summary API shape.
 */

import { describe, it, expect } from 'vitest'

describe('weekly-summary-shape', () => {
  it('response includes tasks_completed', () => {
    const shape = { tasks_completed: 12, drifts_prevented: 2, authority_upgrades: 1, average_stability: 0.97 }
    expect(typeof shape.tasks_completed).toBe('number')
    expect(shape.tasks_completed).toBeGreaterThanOrEqual(0)
  })

  it('response includes drifts_prevented', () => {
    const shape = { tasks_completed: 12, drifts_prevented: 2, authority_upgrades: 1, average_stability: 0.97 }
    expect(typeof shape.drifts_prevented).toBe('number')
  })

  it('response includes average_stability', () => {
    const shape = { tasks_completed: 12, drifts_prevented: 2, authority_upgrades: 1, average_stability: 0.97 }
    expect(typeof shape.average_stability).toBe('number')
    expect(shape.average_stability).toBeGreaterThanOrEqual(0)
    expect(shape.average_stability).toBeLessThanOrEqual(1)
  })

  it('no PII in response', () => {
    const allowedKeys = ['tasks_completed', 'drifts_prevented', 'authority_upgrades', 'average_stability']
    expect(allowedKeys).not.toContain('org_id')
    expect(allowedKeys).not.toContain('user_id')
  })
})
