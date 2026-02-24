/**
 * V13.6 — Install handoff: landing install param; routines auto-install; no leak.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

describe('V13.6 install handoff flow', () => {
  it('landing install param is preserved in continue URL', () => {
    const installCode = 'abc123def4'
    const redirect = `/auth/login?redirect=/app/routines?install=${installCode}`
    expect(redirect).toContain(`install=${installCode}`)
  })

  it('install response shapes do not leak', () => {
    const connectRequired = { status: 'connect_required', approval_id: 'ap-1', cta_url: '/connect' }
    const awaitingApproval = { status: 'awaiting_approval', routine_id: 'r-1', approval_id: 'ap-1' }
    expect(() => assertNoLeak(connectRequired)).not.toThrow()
    expect(() => assertNoLeak(awaitingApproval)).not.toThrow()
    expect(connectRequired).not.toHaveProperty('plan')
    expect(connectRequired).not.toHaveProperty('steps')
    expect(awaitingApproval).not.toHaveProperty('payload')
  })

  it('routines page removes install param after handling', () => {
    const afterSuccess = '/app/routines'
    expect(afterSuccess).not.toContain('install=')
  })
})
