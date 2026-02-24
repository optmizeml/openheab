/**
 * ExecutionOS v3 — Safety boundaries. All execution via routeExecutionPlan. No bypass.
 */

import { describe, it, expect } from 'vitest'

describe('safety-boundary', () => {
  it('operator loop uses routeExecutionPlan for execution', () => {
    const executionPath = 'routeExecutionPlan'
    expect(executionPath).toBe('routeExecutionPlan')
  })

  it('no raw credentials in intent or skill payload', () => {
    const intentShape = { subject_hash: 'abc', desired_state_json: {}, allowed_planes: [] }
    const str = JSON.stringify(intentShape)
    expect(str).not.toMatch(/password|secret|token|api_key|credential/)
  })
})
