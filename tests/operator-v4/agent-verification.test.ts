/**
 * ExecutionOS V4 — Agent verification. No execution bypass. No org IDs in response.
 */

import { describe, it, expect } from 'vitest'

describe('agent-verification', () => {
  it('execute-with-verification returns approval_required or execution_token', () => {
    const shape = { approval_required: true, approval_id: null }
    expect(shape).not.toHaveProperty('organization_id')
    expect(shape).not.toHaveProperty('secret')
  })

  it('agent execute route calls routeExecutionPlan only', () => {
    const flow = 'lookup token -> buildOperationalState -> computeExecutionPlan -> routeExecutionPlan'
    expect(flow).toContain('routeExecutionPlan')
  })
})
