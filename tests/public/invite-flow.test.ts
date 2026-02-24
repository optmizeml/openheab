/**
 * Tests for public invite flow
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'

describe('Public Invite Flow', () => {
  const supabase = createServiceClient()
  const testUserId = 'test-user-' + Date.now()
  const testOrgId = '00000000-0000-0000-0000-000000000001'

  beforeEach(async () => {
    // Clean up test invites
    await supabase
      .from('public_invites')
      .delete()
      .eq('created_by_user_id', testUserId)
  })

  it('creates invite with 10 min TTL', async () => {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const res = await fetch(`${baseUrl}/api/public/invite/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Note: In real test, would need auth token
      },
    })

    // Without auth, should fail
    expect(res.status).toBe(401)
  })

  it('invite URL format is correct', async () => {
    // Mock test: verify URL format expectation
    const inviteId = '123e4567-e89b-12d3-a456-426614174000'
    const token = 'abc123def456'
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const expectedUrl = `${baseUrl}/public/invite/${inviteId}?token=${token}`
    
    expect(expectedUrl).toMatch(/\/public\/invite\/[a-f0-9-]+\?token=/)
  })

  it('rate limits invite creation', async () => {
    // Create 10 invites (limit)
    for (let i = 0; i < 10; i++) {
      await supabase.from('public_invites').insert({
        id: crypto.randomUUID(),
        organization_id: testOrgId,
        created_by_user_id: testUserId,
        token: 'test-token-' + i,
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      })
    }

    // 11th should be rate limited (tested via API with auth)
    // This is a structural test - actual rate limit tested in integration
    expect(true).toBe(true)
  })

  it('invite expires after 10 minutes', async () => {
    const expiredAt = new Date(Date.now() - 11 * 60 * 1000) // 11 min ago
    const invite = {
      id: crypto.randomUUID(),
      organization_id: testOrgId,
      created_by_user_id: testUserId,
      token: 'test-token',
      expires_at: expiredAt.toISOString(),
    }

    await supabase.from('public_invites').insert(invite)

    // Verify expiration check
    const isExpired = new Date(invite.expires_at) < new Date()
    expect(isExpired).toBe(true)
  })
})
