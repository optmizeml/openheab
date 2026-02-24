/**
 * When multiple identities match a provider/scope, "choose account" UX is required.
 * Contract: do not auto-pick when count > 1.
 */

import { describe, it, expect } from 'vitest'

interface IdentityLike {
  id: string
  user_id: string
  provider: string
  label?: string
}

function selectIdentity(
  identities: IdentityLike[],
  provider: string,
  _scope?: string
): IdentityLike | 'CHOOSE_REQUIRED' {
  const matches = identities.filter((i) => i.provider === provider)
  if (matches.length === 0) return 'CHOOSE_REQUIRED'
  if (matches.length === 1) return matches[0]
  return 'CHOOSE_REQUIRED'
}

describe('Identity selection required', () => {
  it('single identity for provider returns that identity', () => {
    const identities: IdentityLike[] = [
      { id: 'i1', user_id: 'u1', provider: 'google', label: 'Work' },
    ]
    const result = selectIdentity(identities, 'google')
    expect(result).not.toBe('CHOOSE_REQUIRED')
    expect((result as IdentityLike).id).toBe('i1')
  })

  it('multiple identities for provider returns CHOOSE_REQUIRED', () => {
    const identities: IdentityLike[] = [
      { id: 'i1', user_id: 'u1', provider: 'google', label: 'Work' },
      { id: 'i2', user_id: 'u1', provider: 'google', label: 'Personal' },
    ]
    const result = selectIdentity(identities, 'google')
    expect(result).toBe('CHOOSE_REQUIRED')
  })

  it('zero identities for provider returns CHOOSE_REQUIRED (do not auto-pick other provider)', () => {
    const identities: IdentityLike[] = [
      { id: 'i1', user_id: 'u1', provider: 'slack' },
    ]
    const result = selectIdentity(identities, 'google')
    expect(result).toBe('CHOOSE_REQUIRED')
  })
})
