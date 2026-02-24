import { NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe/client'
import { createServiceClient } from '@/lib/supabase/service'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

// Reconciliation job: Sync Stripe subscriptions with local DB
// Run daily via cron to repair any mismatches
export async function POST(request: Request) {
  // Verify cron secret (optional but recommended)
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  let reconciled = 0
  let errors = 0

  try {
    // Get all users with Stripe subscriptions
    const { data: subscriptions, error: fetchError } = await supabase
      .from('user_subscriptions')
      .select('user_id, stripe_customer_id, stripe_subscription_id, plan_id, status, current_period_end')
      .not('stripe_subscription_id', 'is', null)

    if (fetchError) {
      console.error('Failed to fetch subscriptions:', fetchError)
      return NextResponse.json({ error: fetchError.message }, { status: 500 })
    }

    if (!subscriptions || subscriptions.length === 0) {
      return NextResponse.json({ reconciled: 0, message: 'No subscriptions to reconcile' })
    }

    // Reconcile each subscription
    for (const sub of subscriptions) {
      try {
        if (!sub.stripe_subscription_id) continue

        // Fetch subscription from Stripe
        const stripeSubscription = await stripe.subscriptions.retrieve(sub.stripe_subscription_id)

        // Determine plan_id from subscription items
        let planId = sub.plan_id || 'free'
        if (stripeSubscription.items?.data?.[0]?.price?.id) {
          const { data: proPlan } = await supabase
            .from('subscription_plans')
            .select('stripe_price_id')
            .eq('id', 'pro')
            .single()

          if (proPlan?.stripe_price_id === stripeSubscription.items.data[0].price.id) {
            planId = 'pro'
          } else {
            planId = 'free'
          }
        }

        // Check if local state matches Stripe
        const localStatus = sub.status
        const stripeStatus = stripeSubscription.status
        const needsUpdate = 
          localStatus !== stripeStatus ||
          sub.plan_id !== planId ||
          new Date(sub.current_period_end || 0).getTime() !== stripeSubscription.current_period_end * 1000

        if (needsUpdate) {
          // Update local subscription to match Stripe
          await supabase
            .from('user_subscriptions')
            .update({
              plan_id: planId,
              status: stripeStatus,
              current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
              current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
              cancel_at_period_end: stripeSubscription.cancel_at_period_end || false,
            })
            .eq('user_id', sub.user_id)

          reconciled++
          console.log(`Reconciled subscription for user ${sub.user_id}: ${localStatus} -> ${stripeStatus}`)
        }

        // Handle canceled subscriptions that have passed period_end
        if (stripeStatus === 'canceled' && stripeSubscription.current_period_end * 1000 < Date.now()) {
          // Ensure downgraded to free
          if (sub.plan_id !== 'free') {
            await supabase
              .from('user_subscriptions')
              .update({
                plan_id: 'free',
                status: 'canceled',
              })
              .eq('user_id', sub.user_id)
            reconciled++
          }
        }
      } catch (err: any) {
        errors++
        console.error(`Failed to reconcile subscription for user ${sub.user_id}:`, err.message)
        
        // If subscription not found in Stripe, mark as canceled
        if (err.code === 'resource_missing') {
          await supabase
            .from('user_subscriptions')
            .update({
              status: 'canceled',
              plan_id: 'free',
            })
            .eq('user_id', sub.user_id)
        }
      }
    }

    return NextResponse.json({
      reconciled,
      errors,
      total: subscriptions.length,
    })
  } catch (error: any) {
    console.error('Reconciliation job error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
