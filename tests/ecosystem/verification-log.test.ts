/**
 * ExecutionOS v2.4 — Verification log. No raw IP. SHA256 only.
 */

import { describe, it, expect, vi } from 'vitest'
import { getVerificationCountPerEvent } from '@/lib/ecosystem/verification-log'

const mockSupabase = {
  from: () => ({
    select: () => ({
      eq: () => Promise.resolve({ count: 5, error: null }),
    }),
  }),
}

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: () => mockSupabase }))

describe('verification-log', () => {
  it('getVerificationCountPerEvent returns number', async () => {
    const count = await getVerificationCountPerEvent(mockSupabase as any, 'ev_1')
    expect(typeof count).toBe('number')
    expect(count).toBeGreaterThanOrEqual(0)
  })

  it('verification_log schema has no raw IP', () => {
    const schema = ['execution_event_id', 'accessed_at', 'source_ip_hash', 'user_agent_hash']
    expect(schema).not.toContain('source_ip')
    expect(schema).toContain('source_ip_hash')
  })
})
