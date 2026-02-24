/**
 * Server-side plan refresh: fetch Stripe subscription and update user_subscriptions.
 * Used after checkout return (before webhook may have run) so user gets plan immediately.
 * Unknown priceId NEVER downgrades; leaves existing plan unchanged and logs breadcrumb.
 */

import { createClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe/client'
import { getPlanIdFromStripePriceId } from './plan-entitlements'

export async function refreshPlanFromStripe(userId: string, sessionId?: string | null): Promise<{ planId: 'free' | 'pro' | 'elite'; planTier: 'FREE' | 'PRO' | 'ELITE'; status: string }> {
  const supabase = createClient()

  const { data: subRow } = await supabase
    .from('user_subscriptions')
    .select('stripe_customer_id, stripe_subscription_id, plan_id')
    .eq('user_id', userId)
    .single()

  let subscriptionId: string | null = subRow?.stripe_subscription_id ?? null

  if (sessionId && !subscriptionId) {
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription'] })
      const sub = session.subscription
      if (typeof sub === 'object' && sub?.id) {
        subscriptionId = sub.id
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id
        if (customerId && !subRow?.stripe_customer_id) {
          await supabase
            .from('user_subscriptions')
            .upsert({
              user_id: userId,
              plan_id: 'free',
              stripe_customer_id: customerId,
              status: 'active',
            }, { onConflict: 'user_id' })
        }
      }
    } catch (e) {
      console.warn('refreshPlanFromStripe: session retrieve failed', (e as Error).message)
    }
  }

  if (!subscriptionId) {
    const stripeCustomerId = subRow?.stripe_customer_id
    if (stripeCustomerId) {
      const subs = await stripe.subscriptions.list({ customer: stripeCustomerId, status: 'all', limit: 1 })
      if (subs.data?.[0]?.id) subscriptionId = subs.data[0].id
    }
  }

  if (!subscriptionId) {
    const existing = (subRow?.plan_id ?? 'free') as 'free' | 'pro' | 'elite'
    return { planId: existing, planTier: existing.toUpperCase() as 'FREE' | 'PRO' | 'ELITE', status: 'active' }
  }

  const stripeSubscription = await stripe.subscriptions.retrieve(subscriptionId)
  const priceId = stripeSubscription.items?.data?.[0]?.price?.id ?? null
  let planId = getPlanIdFromStripePriceId(priceId)

  if (priceId && planId === 'free') {
    try {
      const { addBreadcrumb } = await import('@/lib/utils/sentry-integration')
      addBreadcrumb('refresh-plan: unknown price ID (plan unchanged)', 'stripe', 'warning', { priceId, userId })
    } catch { /* Sentry optional */ }
    planId = (subRow?.plan_id ?? 'free') as 'free' | 'pro' | 'elite'
  }

  const status = stripeSubscription.status ?? 'active'

  await supabase
    .from('user_subscriptions')
    .upsert({
      user_id: userId,
      plan_id: planId,
      stripe_customer_id: subRow?.stripe_customer_id ?? (typeof stripeSubscription.customer === 'string' ? stripeSubscription.customer : stripeSubscription.customer?.id),
      stripe_subscription_id: stripeSubscription.id,
      status,
      current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
      current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
      cancel_at_period_end: stripeSubscription.cancel_at_period_end ?? false,
    }, { onConflict: 'user_id' })

  return { planId, planTier: planId.toUpperCase() as 'FREE' | 'PRO' | 'ELITE', status }
}
