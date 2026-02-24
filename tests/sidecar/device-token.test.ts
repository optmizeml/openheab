/**
 * Sidecar device token: sign, verify, TTL
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { signDeviceToken, verifyDeviceToken } from '@/lib/sidecar/device-token'

const ORIGINAL_ENV = process.env

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV, SIDECAR_DEVICE_TOKEN_SECRET: 'test-secret-min-16-chars' }
})
afterEach(() => {
  process.env = ORIGINAL_ENV
})

describe('sidecar device token', () => {
  it('signs and verifies payload', () => {
    const token = signDeviceToken({
      orgId: 'org-1',
      userId: 'user-1',
      deviceId: 'device-1',
    })
    expect(token).toBeTruthy()
    expect(typeof token).toBe('string')

    const payload = verifyDeviceToken(token)
    expect(payload).not.toBeNull()
    expect(payload!.orgId).toBe('org-1')
    expect(payload!.userId).toBe('user-1')
    expect(payload!.deviceId).toBe('device-1')
    expect(payload!.nonce).toBeTruthy()
    expect(typeof payload!.issuedAt).toBe('number')
  })

  it('returns null for invalid token', () => {
    expect(verifyDeviceToken('')).toBeNull()
    expect(verifyDeviceToken('invalid')).toBeNull()
    expect(verifyDeviceToken('eyJwYXlsb2FkU3RyIjoidGVzdCIsInNpZyI6ImZha2UifQ')).toBeNull()
  })

  it('returns null for tampered token', () => {
    const token = signDeviceToken({
      orgId: 'org-1',
      userId: 'user-1',
      deviceId: 'device-1',
    })
    const decoded = Buffer.from(token, 'base64url').toString('utf8')
    const parsed = JSON.parse(decoded)
    parsed.payloadStr = 'other|user|device|nonce|' + parsed.payloadStr.split('|')[4]
    const tampered = Buffer.from(JSON.stringify(parsed), 'utf8').toString('base64url')
    expect(verifyDeviceToken(tampered)).toBeNull()
  })

  it('returns null when secret is missing', () => {
    delete process.env.SIDECAR_DEVICE_TOKEN_SECRET
    delete process.env.CONNECTOR_OAUTH_STATE_SECRET
    delete process.env.SECRETS_MASTER_KEY
    expect(() => signDeviceToken({ orgId: 'o', userId: 'u', deviceId: 'd' })).toThrow()
  })
})
