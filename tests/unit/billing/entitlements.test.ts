import { describe, it, expect, vi, beforeEach } from 'vitest'
import { resolveEntitlements } from '@/lib/utils/entitlements'
import { createServiceClient } from '@/lib/supabase/service'

// Mock Supabase
const mockRpc = vi.fn()
const mockSelect = vi.fn()
const mockFrom = vi.fn(() => ({
  select: mockSelect,
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({
    from: mockFrom,
    rpc: mockRpc,
  }),
}))

describe('Entitlements Resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should return free plan for user with no subscription', async () => {
    // Mock RPC to return no subscription
    mockRpc.mockResolvedValue({ data: [], error: null })
    
    // Mock free plan fallback
    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: {
            id: 'free',
            max_orchestrator_runs_per_day: 1,
            max_actions_per_run: 10,
            max_external_sends_per_run: 3,
            autopilot_mode_allowed: ['safe_autopilot'],
          },
          error: null,
        })),
      })),
    })

    const entitlements = await resolveEntitlements('user-123')

    expect(entitlements.effectivePlanId).toBe('free')
    expect(entitlements.maxRunsPerDay).toBe(1)
    expect(entitlements.isPro).toBe(false)
  })

  it('should return Pro for active subscription', async () => {
    mockRpc.mockResolvedValue({
      data: [{
        plan_id: 'pro',
        effective_plan_id: 'pro',
        max_runs_per_day: null,
        max_actions_per_run: 25,
        max_sends_per_run: 10,
        autopilot_modes: ['safe_autopilot', 'full_autopilot'],
        status: 'active',
      }],
      error: null,
    })

    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: {
            current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            cancel_at_period_end: false,
          },
          error: null,
        })),
      })),
    })

    const entitlements = await resolveEntitlements('user-123')

    expect(entitlements.effectivePlanId).toBe('pro')
    expect(entitlements.isPro).toBe(true)
    expect(entitlements.maxRunsPerDay).toBeNull() // Unlimited
    expect(entitlements.status).toBe('active')
  })

  it('should downgrade to Free for canceled subscription past period_end', async () => {
    const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

    mockRpc.mockResolvedValue({
      data: [{
        plan_id: 'pro',
        effective_plan_id: 'free', // Past period_end
        max_runs_per_day: 1,
        max_actions_per_run: 10,
        max_sends_per_run: 3,
        autopilot_modes: ['safe_autopilot'],
        status: 'canceled',
      }],
      error: null,
    })

    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: {
            current_period_end: pastDate,
            cancel_at_period_end: true,
          },
          error: null,
        })),
      })),
    })

    const entitlements = await resolveEntitlements('user-123')

    expect(entitlements.effectivePlanId).toBe('free')
    expect(entitlements.isPro).toBe(false)
    expect(entitlements.status).toBe('canceled')
  })

  it('should keep Pro for canceled subscription before period_end', async () => {
    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()

    mockRpc.mockResolvedValue({
      data: [{
        plan_id: 'pro',
        effective_plan_id: 'pro', // Still within period
        max_runs_per_day: null,
        max_actions_per_run: 25,
        max_sends_per_run: 10,
        autopilot_modes: ['safe_autopilot', 'full_autopilot'],
        status: 'canceled',
      }],
      error: null,
    })

    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: {
            current_period_end: futureDate,
            cancel_at_period_end: true,
          },
          error: null,
        })),
      })),
    })

    const entitlements = await resolveEntitlements('user-123')

    expect(entitlements.effectivePlanId).toBe('pro')
    expect(entitlements.isPro).toBe(true)
    expect(entitlements.status).toBe('canceled')
    expect(entitlements.cancelAtPeriodEnd).toBe(true)
  })

  it('should handle past_due with grace period', async () => {
    const recentPeriodEnd = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString() // 2 days ago

    mockRpc.mockResolvedValue({
      data: [{
        plan_id: 'pro',
        effective_plan_id: 'pro', // Still in grace period
        max_runs_per_day: null,
        max_actions_per_run: 25,
        max_sends_per_run: 10,
        autopilot_modes: ['safe_autopilot', 'full_autopilot'],
        status: 'past_due',
      }],
      error: null,
    })

    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: {
            current_period_end: recentPeriodEnd,
            cancel_at_period_end: false,
          },
          error: null,
        })),
      })),
    })

    const entitlements = await resolveEntitlements('user-123')

    expect(entitlements.effectivePlanId).toBe('pro')
    expect(entitlements.status).toBe('past_due')
  })
})
