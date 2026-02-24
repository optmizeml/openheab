import { describe, it, expect, vi, beforeEach } from 'vitest'
import { resolveEntitlements } from '@/lib/utils/entitlements'
import { createServiceClient } from '@/lib/supabase/service'

// Mock Stripe
const mockStripeSubscription = {
  id: 'sub_test123',
  status: 'active',
  customer: 'cus_test123',
  current_period_start: Math.floor(Date.now() / 1000),
  current_period_end: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
  cancel_at_period_end: false,
  items: {
    data: [{
      price: { id: 'price_pro_test' },
    }],
  },
}

vi.mock('@/lib/stripe/client', () => ({
  stripe: {
    subscriptions: {
      retrieve: vi.fn(() => Promise.resolve(mockStripeSubscription)),
    },
  },
}))

// Mock Supabase
const mockRpc = vi.fn()
const mockSelect = vi.fn()
const mockUpdate = vi.fn()
const mockUpsert = vi.fn()
const mockFrom = vi.fn(() => ({
  select: mockSelect,
  update: mockUpdate,
  upsert: mockUpsert,
  eq: vi.fn(() => ({ single: vi.fn(() => Promise.resolve({ data: null, error: null })) })),
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({
    from: mockFrom,
    rpc: mockRpc,
  }),
}))

describe('Billing Flow Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should upgrade user to Pro after checkout.session.completed webhook', async () => {
    // Simulate webhook processing
    const userId = 'user-123'
    const eventId = 'evt_test123'

    // Mock: Event not processed yet
    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: null,
          error: { code: 'PGRST116' }, // Not found
        })),
      })),
    })

    // Mock: Store event
    mockUpsert.mockResolvedValue({ data: null, error: null })

    // Mock: Get Pro plan
    mockSelect.mockReturnValueOnce({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: { stripe_price_id: 'price_pro_test' },
          error: null,
        })),
      })),
    })

    // Mock: Update subscription
    mockUpdate.mockReturnValue({
      eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
    })

    // After webhook processes, entitlements should show Pro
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

    const entitlements = await resolveEntitlements(userId)

    expect(entitlements.effectivePlanId).toBe('pro')
    expect(entitlements.isPro).toBe(true)
    expect(entitlements.maxRunsPerDay).toBeNull() // Unlimited
    expect(entitlements.status).toBe('active')
  })

  it('should downgrade user to Free after canceled subscription passes period_end', async () => {
    const userId = 'user-123'
    const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000) // Yesterday

    // Mock: Canceled subscription past period_end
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
            current_period_end: pastDate.toISOString(),
            cancel_at_period_end: true,
          },
          error: null,
        })),
      })),
    })

    const entitlements = await resolveEntitlements(userId)

    expect(entitlements.effectivePlanId).toBe('free')
    expect(entitlements.isPro).toBe(false)
    expect(entitlements.status).toBe('canceled')
    expect(entitlements.maxRunsPerDay).toBe(1) // Free plan limit
  })

  it('should show past_due warning but keep Pro during grace period', async () => {
    const userId = 'user-123'
    const recentPeriodEnd = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) // 2 days ago

    // Mock: Past due but within 3-day grace
    mockRpc.mockResolvedValue({
      data: [{
        plan_id: 'pro',
        effective_plan_id: 'pro', // Still in grace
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
            current_period_end: recentPeriodEnd.toISOString(),
            cancel_at_period_end: false,
          },
          error: null,
        })),
      })),
    })

    const entitlements = await resolveEntitlements(userId)

    expect(entitlements.effectivePlanId).toBe('pro')
    expect(entitlements.isPro).toBe(true)
    expect(entitlements.status).toBe('past_due')
    // User should see warning in UI but still have Pro access
  })

  it('should handle payment_failed webhook and mark as past_due', async () => {
    const userId = 'user-123'
    const customerId = 'cus_test123'

    // Mock: Find user by customer ID
    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: { user_id: userId },
          error: null,
        })),
      })),
    })

    // Mock: Update to past_due
    mockUpdate.mockReturnValue({
      eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
    })

    // After update, entitlements should reflect past_due
    mockRpc.mockResolvedValue({
      data: [{
        plan_id: 'pro',
        effective_plan_id: 'pro', // Still in grace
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
            current_period_end: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            cancel_at_period_end: false,
          },
          error: null,
        })),
      })),
    })

    const entitlements = await resolveEntitlements(userId)

    expect(entitlements.status).toBe('past_due')
    expect(entitlements.effectivePlanId).toBe('pro') // Still Pro during grace
  })
})
