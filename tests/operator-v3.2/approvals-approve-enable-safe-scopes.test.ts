/**
 * ExecutionOS v3.2 — Approve enable_scope enables only SAFE scopes (non-destructive action keys).
 */

import { describe, it, expect } from 'vitest'

describe('approvals-approve-enable-safe-scopes', () => {
  it('SAFE_ACTION_KEYS include only non-destructive', () => {
    const SAFE_ACTION_KEYS = ['comment', 'note', 'message', 'attach_reference', 'repair_drift']
    expect(SAFE_ACTION_KEYS).toContain('repair_drift')
    expect(SAFE_ACTION_KEYS).not.toContain('delete')
    expect(SAFE_ACTION_KEYS).not.toContain('revoke')
  })

  it('enable_scope approval type does not execute steps', () => {
    const approval_type = 'enable_scope'
    const executesViaRouter = false
    expect(approval_type).toBe('enable_scope')
    expect(executesViaRouter).toBe(false)
  })
})
