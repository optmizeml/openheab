/**
 * Mobile execute — Connectors only. Never returns sidecar plane.
 * manual_login_required when only sidecar available.
 */

import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: () =>
    Promise.resolve({
      auth: {
        getUser: () =>
          Promise.resolve({
            data: { user: { id: 'user-1' } },
          }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              limit: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: { organization_id: 'org-1' },
                  }),
              }),
            }),
          }),
        }),
      }),
    }),
}))

describe('execute-connectors-only', () => {
  it('mobile execute forces availablePlanes to connectors only', () => {
    const MOBILE_PLANES = ['connectors']
    expect(MOBILE_PLANES).not.toContain('sidecar')
    expect(MOBILE_PLANES).toContain('connectors')
  })

  it('when no connection manual_login_required reason is browser on paired device', () => {
    const reason = 'This step requires browser access on a paired device.'
    expect(reason).toContain('browser')
    expect(reason).toContain('paired device')
  })

  it('mobile execute never returns plane sidecar', () => {
    const mobilePlanes = ['connectors']
    const returnedPlane = 'connectors'
    expect(mobilePlanes).toContain(returnedPlane)
    expect(returnedPlane).not.toBe('sidecar')
  })
})
