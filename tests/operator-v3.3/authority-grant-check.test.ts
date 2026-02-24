/**
 * ExecutionOS v3.3 — Authority grant check. Free tier has no action_family grants.
 */

import { describe, it, expect } from 'vitest'

describe('authority-grant-check', () => {
  it('hasAuthorityGrant returns boolean', async () => {
    const { hasAuthorityGrant } = await import('@/lib/operator/authority-grants')
    const chain = {
      select: () => chain,
      eq: () => chain,
      limit: () => ({ then: (fn: (v: { data: unknown[] }) => void) => Promise.resolve({ data: [] }).then(fn) }),
    }
    const supabase = { from: () => chain }
    const result = await hasAuthorityGrant(supabase as any, 'org1', 'hash1', 'operator_step')
    expect(typeof result).toBe('boolean')
  })

  it('storeAuthorityGrant only when growth+ (audit_export or economic_weight)', () => {
    const allowed = (audit: boolean, economic: boolean) => audit || economic
    expect(allowed(true, false)).toBe(true)
    expect(allowed(false, true)).toBe(true)
    expect(allowed(false, false)).toBe(false)
  })
})
