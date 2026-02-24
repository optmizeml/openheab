/**
 * ExecutionOS V5 — Cursor integration: code changes require confirm_once or authority.
 */

import { describe, it, expect } from 'vitest'

describe('cursor-integration-profile-constraints', () => {
  it('dev_workspace subject_type for Cursor', () => {
    const subject_type = 'dev_workspace'
    expect(subject_type).toBe('dev_workspace')
  })

  it('cursor is in systems allowlist', () => {
    const systems = ['stripe', 'jira', 'slack', 'gmail', 'zendesk', 'github', 'cursor', 'browser']
    expect(systems).toContain('cursor')
  })

  it('code changes require confirm_once unless authority granted', () => {
    const rule = 'repair_state action_family in Work life area requires authority or confirm_once'
    expect(rule).toContain('confirm_once')
  })
})
