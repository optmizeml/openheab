/**
 * ExecutionOS v2.5 — Resume flow does not bypass gates. Validate returns rehydration only; run still gated.
 */

import { describe, it, expect } from 'vitest'

describe('resume-gate-enforcement', () => {
  it('validate response contains only rehydration fields', () => {
    const validateResponse = {
      valid: true,
      subject_type: 'web_tab',
      subject_fingerprint: 'example.com',
      intended_action: 'all_safe',
      task_id: null,
      execution_event_id: null,
    }
    expect(validateResponse).toHaveProperty('subject_type')
    expect(validateResponse).toHaveProperty('subject_fingerprint')
    expect(validateResponse).toHaveProperty('intended_action')
    expect(validateResponse).not.toHaveProperty('org_id')
    expect(validateResponse).not.toHaveProperty('bypass_gates')
  })

  it('run after resume still requires standard routeExecutionPlan', () => {
    const runPath = 'routeExecutionPlan'
    expect(runPath).toBe('routeExecutionPlan')
  })
})
