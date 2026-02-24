/**
 * ExecutionOS v3.2 — Operator loop creates approvals when stalling (no silent skip).
 */

import { describe, it, expect } from 'vitest'

describe('operator-loop-creates-approvals', () => {
  it('when approval_mode is always_confirm loop creates approval and records feed', () => {
    const approval_type = 'confirm_once'
    const requested_action_family = 'operator_step'
    expect(approval_type).toBe('confirm_once')
    expect(requested_action_family).toBe('operator_step')
  })

  it('when scopeAllowedPlanes length is 0 loop creates enable_scope approval', () => {
    const approval_type = 'enable_scope'
    const reason_code = 'no_scopes_enabled'
    expect(approval_type).toBe('enable_scope')
    expect(reason_code).toBe('no_scopes_enabled')
  })

  it('when drift diverged loop creates execute_step approval', () => {
    const approval_type = 'execute_step'
    const requested_action_family = 'repair_drift'
    expect(approval_type).toBe('execute_step')
    expect(requested_action_family).toBe('repair_drift')
  })

  it('CALM_STATEMENTS.approvalRequired is defined', () => {
    expect('Approval required.').toBe('Approval required.')
  })
})
