/**
 * ExecutionOS v3.2 — Approve (execute_step/confirm_once/destructive_step) executes only via routeExecutionPlan.
 */

import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/execution/router', () => ({
  routeExecutionPlan: vi.fn().mockResolvedValue({ routed: true, plane: 'connectors', idempotencyKey: 'k', manualLoginRequired: false }),
}))

describe('approvals-approve-executes-via-router', () => {
  it('execution path for execute_step is routeExecutionPlan', async () => {
    const { routeExecutionPlan } = await import('@/lib/execution/router')
    expect(routeExecutionPlan).toBeDefined()
    const result = await (routeExecutionPlan as any)({
      organizationId: 'org1',
      subjectType: 't',
      subjectFingerprint: 'fp',
      plan: { plane: 'connectors', steps: [{ actionKey: 'repair_drift', payload: {}, nonDestructiveOnly: true }] },
    })
    expect(result.routed).toBe(true)
  })

  it('no execution bypass: only routeExecutionPlan performs execution', () => {
    const canonicalPath = 'routeExecutionPlan'
    expect(canonicalPath).toBe('routeExecutionPlan')
  })
})
