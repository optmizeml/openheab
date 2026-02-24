export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe/client'
import { getStripePriceId } from '@/lib/billing/plan-entitlements'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Create Stripe Checkout Session for plan upgrade.
 * Auth required. Rejects unknown plan. Uses server-side price mapping only (no client price IDs).
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const planParam = body.plan ?? body.planTier
    const planTier = typeof planParam === 'string' ? planParam.toUpperCase() : null

    if (!planTier || !['PRO', 'ELITE'].includes(planTier)) {
      return NextResponse.json({ error: 'Invalid plan. Must be pro or elite' }, { status: 400 })
    }

    const priceId = getStripePriceId(planTier as 'PRO' | 'ELITE')
    if (!priceId) {
      return NextResponse.json(
        { error: `Stripe price not configured for ${planTier} plan` },
        { status: 500 }
      )
    }

    // Get or create Stripe customer
    const { data: subscription } = await supabase
      .from('user_subscriptions')
      .select('stripe_customer_id')
      .eq('user_id', user.id)
      .single()

    let customerId = subscription?.stripe_customer_id

    if (!customerId) {
      // Create Stripe customer
      const customer = await stripe.customers.create({
        email: user.email || undefined,
        metadata: {
          userId: user.id,
        },
      })

      customerId = customer.id

      // Save customer ID
      await supabase
        .from('user_subscriptions')
        .upsert({
          user_id: user.id,
          plan_id: 'free',
          stripe_customer_id: customerId,
          status: 'active',
        }, {
          onConflict: 'user_id',
        })
    }

    // Create checkout session (7-day trial; card required at signup, charged after trial)
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      subscription_data: {
        trial_period_days: 7,
      },
      success_url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/pricing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/pricing?canceled=true`,
      metadata: {
        userId: user.id,
        planTier: planTier,
      },
    })

    return NextResponse.json({ sessionId: session.id, url: session.url ?? undefined })
  } catch (error: any) {
    console.error('Stripe checkout error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
