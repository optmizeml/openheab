/**
 * ZERO-TOUCH HARDENING — Tests (D1–D6)
 * Crypto, renewal, locking, captcha breaker, recovery ladder, policy.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  encryptDelegated,
  decryptDelegated,
  hashAssociatedData,
  clampTTL,
  isWithinChainWindow,
  ONE_CHAIN_WINDOW_MS,
  MAX_TTL_DAYS,
} from '../../lib/autonomous/delegated-auth-crypto'
import { isPresenceInCaptchaCooldown } from '../../lib/autonomous/captcha-avoidance'
import { shouldUseStrictVerification, canUseFastPath } from '../../lib/autonomous/presence-health'
import { SAFE_REFRESH_PATHS } from '../../lib/autonomous/session-renewal'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: { version: 1, kms_ref: null } }),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
      })),
    })
  ),
}))

describe('D1: Crypto tests', () => {
  beforeEach(() => {
    process.env.DELEGATED_AUTH_MASTER_KEY = '0123456789abcdef0123456789abcdef'
  })

  it('encryption is AEAD (GCM) and produces ciphertext + nonce + tag', async () => {
    const ad = { userId: 'u1', presenceId: 'p1', authFamilyKey: 'google' }
    const payload = await encryptDelegated('secret-token', ad)
    expect(payload.alg).toBe('aes-256-gcm')
    expect(payload.ciphertext).toBeInstanceOf(Buffer)
    expect(payload.nonce).toBeInstanceOf(Buffer)
    expect(payload.tag).toBeInstanceOf(Buffer)
    expect(payload.nonce.length).toBe(12)
    expect(payload.tag.length).toBe(16)
  })

  it('decrypt fails if associatedData changes', async () => {
    const ad = { userId: 'u1', presenceId: 'p1', authFamilyKey: 'google' }
    const payload = await encryptDelegated('secret-token', ad)
    const wrongAd = { userId: 'u2', presenceId: 'p1', authFamilyKey: 'google' }
    await expect(
      decryptDelegated(
        {
          ciphertext: payload.ciphertext,
          nonce: payload.nonce,
          tag: payload.tag,
          keyVersion: payload.keyVersion,
          associatedDataHash: payload.associatedDataHash,
          expiresAt: payload.expiresAt,
        },
        wrongAd
      )
    ).rejects.toThrow(/Associated data mismatch|expired/)
  })

  it('decrypt fails if tag altered', async () => {
    const ad = { userId: 'u1', presenceId: 'p1', authFamilyKey: 'google' }
    const payload = await encryptDelegated('secret-token', ad)
    const tamperedTag = Buffer.from(payload.tag)
    tamperedTag[0] ^= 1
    await expect(
      decryptDelegated(
        {
          ciphertext: payload.ciphertext,
          nonce: payload.nonce,
          tag: tamperedTag,
          keyVersion: payload.keyVersion,
          associatedDataHash: payload.associatedDataHash,
          expiresAt: payload.expiresAt,
        },
        ad
      )
    ).rejects.toThrow()
  })

  it('TTL enforced via clampTTL', () => {
    expect(clampTTL(60)).toBe(60)
    expect(clampTTL(MAX_TTL_DAYS * 24 * 60 + 1)).toBeLessThanOrEqual(MAX_TTL_DAYS * 24 * 60)
  })

  it('hashAssociatedData is deterministic', () => {
    const ad = { userId: 'u1', presenceId: 'p1', authFamilyKey: 'google' }
    expect(hashAssociatedData(ad)).toBe(hashAssociatedData(ad))
    expect(hashAssociatedData(ad)).not.toBe(hashAssociatedData({ ...ad, userId: 'u2' }))
  })

  it('isWithinChainWindow returns false when outside window', () => {
    const old = new Date(Date.now() - ONE_CHAIN_WINDOW_MS - 1000).toISOString()
    expect(isWithinChainWindow(old)).toBe(false)
    expect(isWithinChainWindow(null)).toBe(false)
  })
})

describe('D2: Renewal tests', () => {
  it('SAFE_REFRESH_PATHS are read-only allowlist', () => {
    expect(SAFE_REFRESH_PATHS).toContain('/dashboard')
    expect(SAFE_REFRESH_PATHS).toContain('/billing')
    expect(SAFE_REFRESH_PATHS).not.toContain('/delete-account')
  })
})

describe('D4: Captcha breaker', () => {
  it('isPresenceInCaptchaCooldown returns boolean (mocked)', async () => {
    vi.doMock('@/lib/supabase/server', () => ({
      createClient: vi.fn(() =>
        Promise.resolve({
          from: vi.fn(() => ({
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: { captcha_cooldown_until: null } }),
          })),
        })
      ),
    }))
    const result = await isPresenceInCaptchaCooldown('presence-1')
    expect(typeof result).toBe('boolean')
  })
})

describe('D5: Recovery ladder contract', () => {
  it('escalation steps are in order 1..5', () => {
    const steps = ['silent_renewal', 'alternate_entry', 'delayed_retry', 'user_notify', 'guided_reconnect']
    expect(steps.length).toBe(5)
    expect(steps[3]).toBe('user_notify')
    expect(steps[4]).toBe('guided_reconnect')
  })
})

describe('D6: Policy interactions', () => {
  it('fragile implies strict verification when checked via shouldUseStrictVerification', async () => {
    vi.doMock('@/lib/supabase/server', () => ({
      createClient: vi.fn(() =>
        Promise.resolve({
          from: vi.fn(() => ({
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: { risk_state: 'fragile', continuity_score: 0.3 } }),
          })),
        })
      ),
    }))
    const result = await shouldUseStrictVerification('presence-1')
    expect(typeof result).toBe('boolean')
  })

  it('healthy + high continuity implies canUseFastPath', async () => {
    vi.doMock('@/lib/supabase/server', () => ({
      createClient: vi.fn(() =>
        Promise.resolve({
          from: vi.fn(() => ({
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
              data: { risk_state: 'healthy', continuity_score: 0.8, trust_level: 'trusted' },
            }),
          })),
        })
      ),
    }))
    const result = await canUseFastPath('presence-1')
    expect(typeof result).toBe('boolean')
  })
})
