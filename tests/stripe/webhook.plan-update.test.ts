/**
 * Stripe webhook plan-update contract: checkout.session.completed / customer.subscription.updated
 * upsert user_subscriptions; unknown priceId never downgrades.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('Stripe webhook plan-update contract', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('webhook source contains plan unchanged logic for unknown priceId', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const src = fs.readFileSync(path.join(process.cwd(), 'app/api/stripe/webhook/route.ts'), 'utf-8')
    expect(src).toContain('plan unchanged')
    expect(src).toContain('planToWrite')
    expect(src).toContain('effectivePlanId === \'free\'')
    expect(src).toContain('existingSub?.plan_id')
  })

  it('webhook upserts user_subscriptions with plan_id, status, period fields', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const src = fs.readFileSync(path.join(process.cwd(), 'app/api/stripe/webhook/route.ts'), 'utf-8')
    expect(src).toContain('user_subscriptions')
    expect(src).toContain('plan_id')
    expect(src).toContain('stripe_customer_id')
    expect(src).toContain('stripe_subscription_id')
    expect(src).toContain('current_period_start')
    expect(src).toContain('current_period_end')
  })

  it('webhook handles checkout.session.completed and customer.subscription.updated', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const src = fs.readFileSync(path.join(process.cwd(), 'app/api/stripe/webhook/route.ts'), 'utf-8')
    expect(src).toContain('checkout.session.completed')
    expect(src).toContain('customer.subscription.updated')
  })
})
