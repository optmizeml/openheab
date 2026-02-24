/**
 * ZERO-TOUCH CONNECTORS — OAuth state HMAC signing and TTL
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { signState, verifyState } from '@/lib/execution-connectors/oauth-state-hmac'

const FAKE_SECRET = 'test-secret-min-16-chars'

describe('OAuth state HMAC', () => {
  const origSecret = process.env.CONNECTOR_OAUTH_STATE_SECRET
  const origMaster = process.env.SECRETS_MASTER_KEY

  beforeEach(() => {
    process.env.CONNECTOR_OAUTH_STATE_SECRET = FAKE_SECRET
    delete process.env.SECRETS_MASTER_KEY
  })

  afterEach(() => {
    if (origSecret !== undefined) process.env.CONNECTOR_OAUTH_STATE_SECRET = origSecret
    else delete process.env.CONNECTOR_OAUTH_STATE_SECRET
    if (origMaster !== undefined) process.env.SECRETS_MASTER_KEY = origMaster
  })

  it('signs state and verify returns payload', () => {
    const token = signState({
      orgId: 'org-123',
      provider: 'jira',
      returnTo: '/org/org-123/integrations/connectors',
    })
    expect(token).toBeTruthy()
    expect(typeof token).toBe('string')

    const payload = verifyState(token)
    expect(payload).not.toBeNull()
    expect(payload!.orgId).toBe('org-123')
    expect(payload!.provider).toBe('jira')
    expect(payload!.returnTo).toBe('/org/org-123/integrations/connectors')
    expect(payload!.nonce).toMatch(/^[a-f0-9]{32}$/)
    expect(typeof payload!.issuedAt).toBe('number')
  })

  it('verify returns null for invalid token', () => {
    expect(verifyState('invalid')).toBeNull()
    expect(verifyState('')).toBeNull()
    expect(verifyState(signState({ orgId: 'a', provider: 'b', returnTo: '/' }).slice(0, 10))).toBeNull()
  })

  it('verify returns null when signature tampered', () => {
    const token = signState({ orgId: 'org-1', provider: 'jira', returnTo: '/' })
    const tampered = token.slice(0, -4) + 'xxxx'
    expect(verifyState(tampered)).toBeNull()
  })

  it('verify returns null after TTL (10 min)', async () => {
    const token = signState({ orgId: 'org-1', provider: 'slack', returnTo: '/' })
    const payload = verifyState(token)
    expect(payload).not.toBeNull()

    vi.useFakeTimers()
    vi.setSystemTime(new Date(payload!.issuedAt + 11 * 60 * 1000))
    const expired = verifyState(token)
    vi.useRealTimers()
    expect(expired).toBeNull()
  })

  it('different secrets produce incompatible tokens', () => {
    process.env.CONNECTOR_OAUTH_STATE_SECRET = 'secret-a-16chars!!'
    const tokenA = signState({ orgId: 'org-1', provider: 'jira', returnTo: '/' })

    process.env.CONNECTOR_OAUTH_STATE_SECRET = 'secret-b-16chars!!'
    const payloadB = verifyState(tokenA)
    expect(payloadB).toBeNull()
  })
})
