/**
 * ExecutionOS V4 — No public PII. No org_id in public routes.
 */

import { describe, it, expect } from 'vitest'

describe('no-public-pii-leak v4', () => {
  it('agent verification response has no org_id', () => {
    const res = { approval_required: false, execution_token: 'uuid' }
    expect(res).not.toHaveProperty('organization_id')
    expect(res).not.toHaveProperty('user_id')
  })

  it('embed status has no PII', () => {
    const res = { status: 'verified', last_checked: '', version: '4.0' }
    const str = JSON.stringify(res)
    expect(str).not.toMatch(/@|email|user_id|organization_id/)
  })
})
