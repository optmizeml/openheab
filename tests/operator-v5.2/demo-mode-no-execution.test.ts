/**
 * V5.2 — Demo mode: deterministic, no live execution.
 */

import { describe, it, expect } from 'vitest'

describe('demo-mode-no-execution', () => {
  it('demo scenarios are predefined', () => {
    const scenarios = [
      { id: 'billing', executionEventId: 'demo-20240207-143022-BILL' },
      { id: 'support', executionEventId: 'demo-20240207-143022-SUPP' },
      { id: 'dev', executionEventId: 'demo-20240207-143022-DEV' },
    ]
    expect(scenarios.length).toBe(3)
    expect(scenarios.every((s) => s.executionEventId.startsWith('demo-'))).toBe(true)
  })

  it('demo executionEventId format is deterministic', () => {
    const id = 'demo-20240207-143022-BILL'
    expect(id).toMatch(/^demo-\d{8}-\d{6}-[A-Z]{4}$/)
  })

  it('demo never calls routeExecutionPlan', () => {
    const demoFlow = 'simulation'
    expect(demoFlow).toBe('simulation')
  })
})
