/**
 * ZERO-TOUCH CONNECTORS — Execution safety: guardian halted blocks; degraded blocks destructive; assumed_state causes skip
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computeExecutionPermission } from '@/lib/execution-connectors/execution-policy'

describe('Connectors execution safety', () => {
  const intendedActions = [
    { systemName: 'jira' as const, action: 'comment' as const, params: {} },
    { systemName: 'jira' as const, action: 'close_ticket' as const, params: {} },
  ]

  it('guardian halted blocks all actions', () => {
    const result = computeExecutionPermission({
      guardianMode: 'halted',
      intendedAdapterActions: intendedActions,
      connectionStatus: 'active',
    })
    expect(result.allowedActions).toHaveLength(0)
    expect(result.reasonCodes).toContain('guardian_blocked')
    expect(result.blockedActions.some((b) => b.reasonCode === 'guardian_blocked')).toBe(true)
  })

  it('guardian unsafe blocks all actions', () => {
    const result = computeExecutionPermission({
      guardianMode: 'unsafe',
      intendedAdapterActions: intendedActions,
      connectionStatus: 'active',
    })
    expect(result.allowedActions).toHaveLength(0)
    expect(result.reasonCodes).toContain('guardian_blocked')
  })

  it('guardian degraded allows comment but blocks close_ticket', () => {
    const result = computeExecutionPermission({
      guardianMode: 'degraded',
      intendedAdapterActions: intendedActions,
      connectionStatus: 'active',
    })
    expect(result.allowedActions).toContain('comment')
    expect(result.allowedActions).not.toContain('close_ticket')
    expect(result.reasonCodes).toContain('guardian_degraded')
  })

  it('assumed_state blocks business operations, allows reference-only', () => {
    const result = computeExecutionPermission({
      guardianMode: 'normal',
      operationalState: { assumed: true },
      intendedAdapterActions: [
        { systemName: 'jira', action: 'close_ticket', params: {} },
        { systemName: 'jira', action: 'comment', params: {} },
      ],
      connectionStatus: 'active',
    })
    expect(result.allowedActions).toContain('comment')
    expect(result.allowedActions).not.toContain('close_ticket')
    expect(result.reasonCodes).toContain('assumed_state')
  })

  it('normal mode allows both comment and close_ticket when no operational state', () => {
    const result = computeExecutionPermission({
      guardianMode: 'normal',
      intendedAdapterActions: intendedActions,
      connectionStatus: 'active',
    })
    expect(result.allowedActions).toContain('comment')
    expect(result.allowedActions).toContain('close_ticket')
  })
})
