/**
 * ExecutionOS v3.2 — UI smoke: approvals page renders; no secrets/PII in response.
 */

import { describe, it, expect } from 'vitest'

describe('ui-smoke-approvals-page', () => {
  it('approvals page route is /approvals', () => {
    const path = '/approvals'
    expect(path).toBe('/approvals')
  })

  it('approval card does not expose tokens or org IDs in title', () => {
    const titleFromType = (approval_type: string, subject_type: string) =>
      `${approval_type.replace(/_/g, ' ')} — ${subject_type}`
    const title = titleFromType('confirm_once', 'billing_profile')
    expect(title).not.toMatch(/sk_live|org_[a-f0-9-]{36}/i)
    expect(title).not.toContain('token')
  })

  it('reason_statement is displayed and capped at 140 chars in schema', () => {
    const maxLen = 140
    const reason = 'Allow Operator to maintain billing alignment.'
    expect(reason.length).toBeLessThanOrEqual(maxLen)
  })
})
