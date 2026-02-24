/**
 * refresh-plan contract: unknown priceId never downgrades; upserts user_subscriptions.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))
vi.mock('@/lib/stripe/client', () => ({
  stripe: {
    checkout: { sessions: { retrieve: vi.fn() } },
    subscriptions: { retrieve: vi.fn(), list: vi.fn() },
  },
}))

describe('refresh-plan contract', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('unknown priceId does not downgrade (leaves existing plan)', async () => {
    process.env.STRIPE_PRICE_PRO = 'price_pro_123'
    process.env.STRIPE_PRICE_ELITE = 'price_elite_456'

    const upsertFn = vi.fn().mockResolvedValue({ error: null })
    const { createClient } = await import('@/lib/supabase/server')
    vi.mocked(createClient).mockReturnValue({
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: { stripe_customer_id: 'cus_x', stripe_subscription_id: 'sub_1', plan_id: 'pro' },
              error: null,
            }),
          })),
        })),
        upsert: upsertFn,
      })),
    } as any)

    const { stripe } = await import('@/lib/stripe/client')
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue({
      id: 'sub_1',
      items: { data: [{ price: { id: 'price_unknown_xyz' } }] },
      status: 'active',
      current_period_start: 1000,
      current_period_end: 2000,
      cancel_at_period_end: false,
      customer: 'cus_x',
    } as any)

    const { refreshPlanFromStripe } = await import('@/lib/billing/refresh-plan')
    const result = await refreshPlanFromStripe('user-1')

    expect(result.planId).toBe('pro')
    expect(result.planTier).toBe('PRO')
    expect(upsertFn).toHaveBeenCalledWith(
      expect.objectContaining({ plan_id: 'pro' }),
      { onConflict: 'user_id' }
    )
  })

  it('known priceId upserts correct plan_id', async () => {
    process.env.STRIPE_PRICE_PRO = 'price_pro_123'

    const upsertFn = vi.fn().mockResolvedValue({ error: null })
    const { createClient } = await import('@/lib/supabase/server')
    vi.mocked(createClient).mockReturnValue({
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: { stripe_customer_id: 'cus_x', stripe_subscription_id: 'sub_1', plan_id: 'free' },
              error: null,
            }),
          })),
        })),
        upsert: upsertFn,
      })),
    } as any)

    const { stripe } = await import('@/lib/stripe/client')
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue({
      id: 'sub_1',
      items: { data: [{ price: { id: 'price_pro_123' } }] },
      status: 'active',
      current_period_start: 1000,
      current_period_end: 2000,
      cancel_at_period_end: false,
      customer: 'cus_x',
    } as any)

    const { refreshPlanFromStripe } = await import('@/lib/billing/refresh-plan')
    const result = await refreshPlanFromStripe('user-1')

    expect(result.planId).toBe('pro')
    expect(result.planTier).toBe('PRO')
    expect(upsertFn).toHaveBeenCalledWith(
      expect.objectContaining({ plan_id: 'pro', stripe_subscription_id: 'sub_1' }),
      { onConflict: 'user_id' }
    )
  })
})
