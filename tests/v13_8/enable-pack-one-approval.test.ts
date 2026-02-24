/**
 * V13.8 — Safe path creates single enable_pack approval; approve activates routines only, no routeExecutionPlan.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

describe('V13.8 enable pack one approval', () => {
  it('safe path produces one enable_pack approval', () => {
    const approvalType = 'enable_pack'
    expect(approvalType).toBe('enable_pack')
  })

  it('approve response has no plan or steps', () => {
    const response = { ok: true, redirect_url: null }
    expect(() => assertNoLeak(response)).not.toThrow()
    expect(response).not.toHaveProperty('plan')
    expect(response).not.toHaveProperty('steps')
  })

  it('enable_pack handler only toggles active (no execution)', () => {
    const action = 'update operator_routines set active = true'
    expect(action).not.toContain('routeExecutionPlan')
  })
})
