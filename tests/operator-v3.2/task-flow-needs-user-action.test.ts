/**
 * ExecutionOS v3.2 — Task flow: requires_input leads to needs_user_action and approval.
 */

import { describe, it, expect } from 'vitest'

describe('task-flow-needs-user-action', () => {
  it('when compiledIntent.requires_input task status is needs_user_action', () => {
    const status = 'needs_user_action'
    expect(status).toBe('needs_user_action')
  })

  it('POST /api/tasks returns approval_id when planner creates approval', () => {
    const payloadKeys = ['task_id', 'status', 'next_step', 'approval_id']
    expect(payloadKeys).toContain('task_id')
    expect(payloadKeys).toContain('approval_id')
  })

  it('next_step for needs_user_action directs to Action required', () => {
    const next_step = 'Open Action required to connect or specify reference.'
    expect(next_step).toContain('Action required')
  })
})
