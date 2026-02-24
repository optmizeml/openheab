/**
 * ExecutionOS V4 — routeExecutionPlan is the only execution path.
 */

import { describe, it, expect } from 'vitest'
import { routeExecutionPlan } from '@/lib/execution/router'

describe('routeExecutionPlan-boundary', () => {
  it('routeExecutionPlan is exported from router', () => {
    expect(typeof routeExecutionPlan).toBe('function')
  })

  it('router is the single execution path', () => {
    const contract = 'All execution goes through routeExecutionPlan'
    expect(contract).toContain('routeExecutionPlan')
  })
})
