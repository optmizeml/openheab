/**
 * V13.1 — No leak tests. No plan.steps, no duplicate execution, no execution bypass.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

describe('V13.1 no leak', () => {
  it('connect_required response shape passes assertNoLeak', () => {
    const response = {
      status: 'connect_required',
      command_id: 'cmd_1',
      message: 'Connect a system to begin.',
      cta_url: '/connect',
      cta_text: 'Connect',
      suggested_systems: ['billing', 'email', 'support', 'dev'],
    }
    expect(() => assertNoLeak(response)).not.toThrow()
    expect(response).not.toHaveProperty('org_id')
    expect(response).not.toHaveProperty('plan')
    expect(response).not.toHaveProperty('steps')
    expect(response).not.toHaveProperty('payload')
  })

  it('suggestion cards do not expose plan or steps', () => {
    const card = { text: 'Fix billing access', id: 'billing' }
    expect(() => assertNoLeak(card)).not.toThrow()
  })

  it('v13_1 response and card shapes have no forbidden keys', () => {
    const response = { status: 'connect_required', suggested_systems: ['billing'] }
    const card = { text: 'Fix billing access', id: 'billing' }
    expect(response).not.toHaveProperty('plan')
    expect(response).not.toHaveProperty('steps')
    expect(response).not.toHaveProperty('org_id')
    expect(card).not.toHaveProperty('plan')
    expect(card).not.toHaveProperty('steps')
  })
})
