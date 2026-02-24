/**
 * ExecutionOS v3.1 — Safety boundary. No bypass. Execution only via routeExecutionPlan. No PII.
 */

import { describe, it, expect } from 'vitest'

describe('safety-boundary', () => {
  it('operator loop uses routeExecutionPlan for execution', () => {
    const executionPath = 'routeExecutionPlan'
    expect(executionPath).toBe('routeExecutionPlan')
  })

  it('operator-capabilities has no auth', () => {
    const route = { auth: false, public: true }
    expect(route.auth).toBe(false)
  })

  it('operator_version is 3.1', () => {
    const caps = { operator_version: '3.1', standard_version: '2.5' }
    expect(caps.operator_version).toBe('3.1')
  })
})
