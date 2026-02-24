export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { stripe } from '@/lib/stripe/client'
import { createServiceClient } from '@/lib/supabase/service'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

// Don't check on module load - check at runtime to avoid build failures
// The check happens in the POST handler

export async function POST(request: Request) {
  const isProduction = process.env.NODE_ENV === 'production'
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  // In production, fail fast if webhook secret is missing
  if (isProduction && !webhookSecret) {
    return NextResponse.json(
      {
        error: 'STRIPE_WEBHOOK_SECRET is required in production',
        message: 'Stripe webhook secret is missing. Webhook processing is disabled.',
        remediation: 'Get this from: https://dashboard.stripe.com/webhooks\nAdd STRIPE_WEBHOOK_SECRET to your environment variables.',
      },
      { status: 503 }
    )
  }

  // Graceful degradation: if webhook secret is missing in dev, return 503
  if (!webhookSecret) {
    return NextResponse.json(
      {
        error: 'Stripe webhook not configured',
        message: 'STRIPE_WEBHOOK_SECRET is not set. Webhook processing is disabled.',
        remediation: 'Set STRIPE_WEBHOOK_SECRET in your environment variables to enable webhook processing.',
      },
      { status: 503 }
    )
  }

  try {
    const body = await request.text()
    const headersList = await headers()
    const signature = headersList.get('stripe-signature')

    if (!signature) {
      return NextResponse.json({ error: 'No signature' }, { status: 400 })
    }

    // Verify webhook signature strictly
    let event
    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
    } catch (err: any) {
      console.error('Stripe webhook signature verification failed:', err.message)
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
    }

    const supabase = createServiceClient()

    // Check if event already processed (idempotency)
    const { data: existingEvent } = await supabase
      .from('stripe_events')
      .select('processed, error_message')
      .eq('event_id', event.id)
      .single()

    if (existingEvent?.processed) {
      // Already processed, return success without side effects
      console.log(`Event ${event.id} already processed, skipping`)
      return NextResponse.json({ received: true, message: 'Already processed' })
    }

    // Store event before processing (for idempotency)
    const { error: insertError } = await supabase
      .from('stripe_events')
      .insert({
        event_id: event.id,
        event_type: event.type,
        processed: false,
        event_data: event.data.object,
      })

    if (insertError && insertError.code !== '23505') {
      // Ignore duplicate key errors (race condition), but log others
      console.error('Failed to store event:', insertError)
    }

    let processingError: string | null = null

    try {
      // Handle subscription events
      if (event.type === 'checkout.session.completed') {
        const session = event.data.object as any
        const userId = session.metadata?.userId

        if (userId && session.subscription) {
          const stripeSubscription = await stripe.subscriptions.retrieve(session.subscription)
          const priceId = stripeSubscription.items?.data?.[0]?.price?.id ?? null
          const { getPlanIdFromStripePriceId } = await import('@/lib/billing/plan-entitlements')
          const effectivePlanId = getPlanIdFromStripePriceId(priceId)
          if (priceId && effectivePlanId === 'free') {
            try {
              const { addBreadcrumb } = await import('@/lib/utils/sentry-integration')
              addBreadcrumb('Stripe webhook: unknown price ID (plan unchanged)', 'stripe', 'warning', { priceId, userId, eventId: event.id })
            } catch { /* Sentry optional */ }
          }
          const { data: existingSub } = await supabase
            .from('user_subscriptions')
            .select('plan_id')
            .eq('user_id', userId)
            .single()
          const planToWrite = priceId && effectivePlanId === 'free'
            ? (existingSub?.plan_id || 'free')
            : effectivePlanId
          const planTier = planToWrite === 'pro' ? 'PRO' : planToWrite === 'elite' ? 'ELITE' : 'FREE'

          await supabase
            .from('user_subscriptions')
            .upsert({
              user_id: userId,
              plan_id: planToWrite,
              stripe_customer_id: typeof session.customer === 'string' ? session.customer : session.customer?.id,
              stripe_subscription_id: stripeSubscription.id,
              status: stripeSubscription.status, // active, trialing, etc.
              current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
              current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
              cancel_at_period_end: stripeSubscription.cancel_at_period_end || false,
            }, {
              onConflict: 'user_id',
            })

          // Update user_plans table
          if (planTier && ['PRO', 'ELITE'].includes(planTier)) {
            const { updateUserPlan } = await import('@/lib/executeos/plans')
            await updateUserPlan(userId, planTier as 'PRO' | 'ELITE')

            // Phase 5: Auto-resume paused goals after upgrade
            const { data: pausedGoals } = await supabase
              .from('goals')
              .select('id')
              .eq('user_id', userId)
              .eq('status', 'paused')

            if (pausedGoals && pausedGoals.length > 0) {
              // Check if goals were paused due to upgrade_required
              for (const pausedGoal of pausedGoals) {
                const { data: upgradeEvents } = await supabase
                  .from('execution_events')
                  .select('id')
                  .eq('goal_id', pausedGoal.id)
                  .eq('kind', 'upgrade_required')
                  .order('ts', { ascending: false })
                  .limit(1)

                if (upgradeEvents && upgradeEvents.length > 0) {
                  // Resume the goal
                  await supabase
                    .from('goals')
                    .update({ status: 'running' })
                    .eq('id', pausedGoal.id)

                  // Get latest run
                  const { data: latestRun } = await supabase
                    .from('execution_runs')
                    .select('id')
                    .eq('goal_id', pausedGoal.id)
                    .order('started_at', { ascending: false })
                    .limit(1)
                    .single()

                  if (latestRun) {
                    const { emitEvent } = await import('@/lib/executeos/engine')
                    await emitEvent(latestRun.id, pausedGoal.id, {
                      kind: 'execution_resumed',
                      message: 'Goal resumed after plan upgrade',
                      data: {
                        planTier,
                        action: 'auto_resume_after_upgrade',
                      },
                    })
                  }
                }
              }
            }
          }
        }
      } else if (event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated') {
        const subscription = event.data.object as any
        const customerId = typeof subscription.customer === 'string'
          ? subscription.customer
          : subscription.customer?.id

        if (!customerId) {
          processingError = 'No customer ID in subscription event'
        } else {
          const { data: userSub } = await supabase
            .from('user_subscriptions')
            .select('user_id, plan_id')
            .eq('stripe_customer_id', customerId)
            .single()

          if (userSub) {
            const priceId = subscription.items?.data?.[0]?.price?.id ?? null
            const { getPlanIdFromStripePriceId } = await import('@/lib/billing/plan-entitlements')
            const planId = getPlanIdFromStripePriceId(priceId)
            if (priceId && planId === 'free') {
              try {
                const { addBreadcrumb } = await import('@/lib/utils/sentry-integration')
                addBreadcrumb('Stripe webhook: unknown price ID (plan unchanged)', 'stripe', 'warning', { priceId, userId: userSub.user_id, eventId: event.id })
              } catch { /* Sentry optional */ }
            }
            const planToWrite = priceId && planId === 'free' ? (userSub.plan_id || 'free') : planId

            await supabase
              .from('user_subscriptions')
              .update({
                plan_id: planToWrite,
                stripe_subscription_id: subscription.id,
                status: subscription.status, // active, trialing, past_due, canceled, unpaid
                current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
                current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
                cancel_at_period_end: subscription.cancel_at_period_end || false,
              })
              .eq('user_id', userSub.user_id)
          }
        }
      } else if (event.type === 'customer.subscription.deleted') {
        const subscription = event.data.object as any
        const customerId = typeof subscription.customer === 'string' 
          ? subscription.customer 
          : subscription.customer?.id

        if (customerId) {
          const { data: userSub } = await supabase
            .from('user_subscriptions')
            .select('user_id')
            .eq('stripe_customer_id', customerId)
            .single()

          if (userSub) {
            // Mark as canceled, but keep Pro access until period_end
            await supabase
              .from('user_subscriptions')
              .update({
                status: 'canceled',
                stripe_subscription_id: null,
                cancel_at_period_end: true,
                // Keep current_period_end so entitlements resolver respects it
              })
              .eq('user_id', userSub.user_id)
          }
        }
      } else if (event.type === 'invoice.paid') {
        const invoice = event.data.object as any
        const customerId = typeof invoice.customer === 'string' 
          ? invoice.customer 
          : invoice.customer?.id

        if (customerId && invoice.subscription) {
          // Payment succeeded, ensure subscription is active
          const { data: userSub } = await supabase
            .from('user_subscriptions')
            .select('user_id')
            .eq('stripe_customer_id', customerId)
            .single()

          if (userSub) {
            await supabase
              .from('user_subscriptions')
              .update({
                status: 'active', // Clear past_due/unpaid status
              })
              .eq('user_id', userSub.user_id)
          }
        }
      } else if (event.type === 'invoice.payment_failed') {
        const invoice = event.data.object as any
        const customerId = typeof invoice.customer === 'string' 
          ? invoice.customer 
          : invoice.customer?.id

        if (customerId && invoice.subscription) {
          // Payment failed, mark as past_due
          const { data: userSub } = await supabase
            .from('user_subscriptions')
            .select('user_id')
            .eq('stripe_customer_id', customerId)
            .single()

          if (userSub) {
            await supabase
              .from('user_subscriptions')
              .update({
                status: 'past_due',
              })
              .eq('user_id', userSub.user_id)
          }
        }
      }

      // Mark event as processed (only if we got here without errors)
      if (!processingError) {
        await supabase
          .from('stripe_events')
          .update({
            processed: true,
            processed_at: new Date().toISOString(),
          })
          .eq('event_id', event.id)
      }

      return NextResponse.json({ received: true })
    } catch (error: any) {
      processingError = error.message
      console.error('Stripe webhook processing error:', error)

      // Mark event as failed
      await supabase
        .from('stripe_events')
        .update({
          processed: false,
          error_message: processingError,
        })
        .eq('event_id', event.id)

      // Return 200 to prevent Stripe retries for non-recoverable errors
      // Log error for investigation
      return NextResponse.json({ 
        received: true, 
        error: processingError 
      }, { status: 200 })
    }
  } catch (error: any) {
    console.error('Stripe webhook error:', error)
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
}
