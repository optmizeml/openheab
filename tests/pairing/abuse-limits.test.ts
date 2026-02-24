/**
 * Tests for pairing abuse rate limits
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'
import { checkSessionCreateRateLimit, checkClaimRateLimit, hashIP } from '@/lib/pairing/rate-limit'

describe('Pairing Abuse Limits', () => {
  const supabase = createServiceClient()
  const testUserId = 'test-user-' + Date.now()
  const testIP = '192.168.1.1'

  beforeEach(async () => {
    // Clean up test sessions
    await supabase
      .from('pairing_sessions')
      .delete()
      .eq('user_id', testUserId)
  })

  it('allows session creation within limits', async () => {
    const result = await checkSessionCreateRateLimit(testUserId, testIP)
    expect(result.allowed).toBe(true)
  })

  it('blocks session creation when rate limit exceeded', async () => {
    // Create 30 sessions (limit)
    for (let i = 0; i < 30; i++) {
      await supabase.from('pairing_sessions').insert({
        user_id: testUserId,
        session_id: 'test-session-' + i,
        status: 'created',
        ip_hash: hashIP(testIP, 'session_create'),
        created_at: new Date().toISOString(),
      })
    }

    const result = await checkSessionCreateRateLimit(testUserId, testIP)
    expect(result.allowed).toBe(false)
    expect(result.retryAfterSeconds).toBeGreaterThan(0)
  })

  it('returns structured error code (no tokens)', async () => {
    // Exceed limit
    for (let i = 0; i < 31; i++) {
      await supabase.from('pairing_sessions').insert({
        user_id: testUserId,
        session_id: 'test-session-' + i,
        status: 'created',
        ip_hash: hashIP(testIP, 'session_create'),
        created_at: new Date().toISOString(),
      })
    }

    const result = await checkSessionCreateRateLimit(testUserId, testIP)
    expect(result.allowed).toBe(false)
    // Ensure no tokens/org IDs in response
    expect(JSON.stringify(result)).not.toMatch(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i)
  })

  it('blocks claim when rate limit exceeded', async () => {
    // Create 30 claimed sessions
    for (let i = 0; i < 30; i++) {
      await supabase.from('pairing_sessions').insert({
        user_id: testUserId,
        session_id: 'test-session-' + i,
        status: 'claimed',
        ip_hash: hashIP(testIP, 'claim'),
        created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
        claimed_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      })
    }

    const result = await checkClaimRateLimit(testUserId, testIP)
    expect(result.allowed).toBe(false)
    expect(result.retryAfterSeconds).toBeGreaterThan(0)
  })
})
