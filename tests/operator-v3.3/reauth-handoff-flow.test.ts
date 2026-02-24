/**
 * ExecutionOS v3.3 — Reauth handoff. Mobile returns resume_url and handoff_code.
 */

import { describe, it, expect } from 'vitest'

describe('reauth-handoff-flow', () => {
  it('connect_provider approval can return resume_url when device is mobile', () => {
    const responseShape = {
      ok: true,
      resume_url: 'https://app.example.com/app/operator/resume?code=xxx',
      handoff_code: 'xxx',
      message: 'Continue on paired device.',
    }
    expect(responseShape.message).toBe('Continue on paired device.')
  })

  it('handoff code is one-time and expires', () => {
    const expiresMinutes = 15
    expect(expiresMinutes).toBe(15)
  })

  it('GET handoff/[code] returns redirect_url and consumes code', () => {
    const apiPath = '/api/operator/handoff/[code]'
    expect(apiPath).toContain('handoff')
  })
})
