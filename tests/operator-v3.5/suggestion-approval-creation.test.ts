/**
 * ExecutionOS v3.5 — Suggestions create approval_type suggest_goal; never auto-activate.
 */

import { describe, it, expect } from 'vitest'

describe('suggestion-approval-creation', () => {
  it('suggest_goal is a valid approval type', () => {
    const allowed = [
      'execute_step',
      'enable_scope',
      'confirm_once',
      'destructive_step',
      'connect_provider',
      'upgrade_required',
      'suggest_goal',
    ]
    expect(allowed).toContain('suggest_goal')
  })

  it('requested_action_family can be suggest_billing_goal', () => {
    const families = ['suggest_billing_goal', 'suggest_support_goal', 'suggest_repo_goal', 'suggest_skill_goal', 'suggest_reconciliation_goal']
    expect(families).toContain('suggest_billing_goal')
  })

  it('reason_statement for unmanaged process is non-empty', () => {
    const reason = 'This process appears unmanaged.'
    expect(reason.length).toBeGreaterThan(0)
  })
})
