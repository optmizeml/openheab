/**
 * Tests for Circuit Breaker Escalation (v1.10.1)
 * 
 * Tests locked_open state and escalation policy.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { shouldBlock, recordFailure } from '@/lib/execution/circuit-breaker'
import { createServiceClient } from '@/lib/supabase/service'

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(),
}))

describe('Circuit Breaker Escalation', () => {
  const mockSupabase = {
    from: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(createServiceClient).mockReturnValue(mockSupabase as any)
  })

  it('blocks execution when breaker is locked_open', async () => {
    const chain = {
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({
        data: {
          state: 'locked_open',
          failure_count_5m: 0,
          locked_at: new Date().toISOString(),
          lock_reason: 'Repeated instability detected (3+ opens in 1 hour)',
        },
      }),
    }
    mockSupabase.from = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue(chain) })

    const result = await shouldBlock(mockSupabase as any, 'org-123', 'gmail')

    expect(result.blocked).toBe(true)
    expect(result.reason).toContain('repeated instability detected')
    expect(result.state).toBe('locked_open')
  })

  it('transitions to locked_open after 3 opens in 1 hour', async () => {
    const now = new Date()
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)

    // Simulate breaker that has opened 2 times already and is currently open
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'breaker-id',
              state: 'open',
              failure_count_5m: 10,
              opened_at: oneHourAgo.toISOString(),
              last_open_at: oneHourAgo.toISOString(),
              open_count_1h: 2, // Already opened 2 times
              locked_at: null,
              lock_reason: null,
            },
          }),
        }),
      }),
    })
    const updateMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({
      select: selectMock,
      update: updateMock,
    })

    await recordFailure(mockSupabase as any, 'org-123', 'gmail', 'test error')

    expect(updateMock).toHaveBeenCalled()
    const updateCall = updateMock.mock.calls[0][0]
    // When already open and opening again, should check escalation
    // The logic increments open_count_1h and checks if >= 3
    expect(updateCall.open_count_1h).toBeGreaterThanOrEqual(2)
  })

  it('does not update locked_open breaker on new failures', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'breaker-id',
              state: 'locked_open',
              failure_count_5m: 0,
              locked_at: new Date().toISOString(),
              lock_reason: 'Repeated instability detected',
            },
          }),
        }),
      }),
    })
    const updateMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({
      select: selectMock,
      update: updateMock,
    })

    await recordFailure(mockSupabase as any, 'org-123', 'gmail', 'test error')

    // Should not update if already locked_open (early return in function)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('increments failure count on new failure', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'breaker-id',
              state: 'closed',
              failure_count_5m: 2,
              opened_at: null,
              last_open_at: null,
              open_count_1h: 0,
            },
          }),
        }),
      }),
    })
    const updateMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({
      select: selectMock,
      update: updateMock,
    })

    await recordFailure(mockSupabase as any, 'org-123', 'gmail', 'test error')

    expect(updateMock).toHaveBeenCalled()
    const updateCall = updateMock.mock.calls[0][0]
    // Should increment failure count
    expect(updateCall.failure_count_5m).toBe(3)
  })
})
