/**
 * ExecutionOS v2.2 — Internal Stripe billing for ExecutionOS products (Growth / Enterprise).
 * Sets organization_features when subscription active. Not coupled to customer billing profile.
 */

import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { createServiceClient } from '@/lib/supabase/service'
import { setOrganizationFeatures } from '@/lib/monetization/feature-flags'

const EXECUTIONOS_GROWTH_PRICE_IDS: string[] = (process.env.EXECUTIONOS_GROWTH_PRICE_IDS || '').split(',').filter(Boolean)
const EXECUTIONOS_ENTERPRISE_PRICE_IDS: string[] = (process.env.EXECUTIONOS_ENTERPRISE_PRICE_IDS || '').split(',').filter(Boolean)

export async function POST(request: NextRequest) {
  try {
    const stripeSignature = request.headers.get('stripe-signature')
    if (!stripeSignature) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 401 })
    }

    const body = await request.text()
    const webhookSecret = process.env.STRIPE_INTERNAL_BILLING_WEBHOOK_SECRET
    if (!webhookSecret) {
      return NextResponse.json({ error: 'Internal billing webhook not configured' }, { status: 500 })
    }

    const stripe = await import('stripe')
    const stripeClient = new stripe.default(process.env.STRIPE_SECRET_KEY || '')
    let event: Stripe.Event
    try {
      event = stripeClient.webhooks.constructEvent(body, stripeSignature, webhookSecret)
    } catch {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    if (event.type !== 'customer.subscription.updated' && event.type !== 'customer.subscription.deleted' && event.type !== 'customer.subscription.created') {
      return NextResponse.json({ ok: true, skipped: true }, { status: 200 })
    }

    const sub = event.data.object as Stripe.Subscription
    const organizationId = (sub.metadata?.organization_id as string) || null
    if (!organizationId) {
      return NextResponse.json({ ok: true, skipped: true }, { status: 200 })
    }

    const status = sub.status
    const active = status === 'active' || status === 'trialing'
    const priceId = typeof sub.items?.data?.[0]?.price?.id === 'string' ? sub.items.data[0].price.id : null

    const isGrowth = priceId && EXECUTIONOS_GROWTH_PRICE_IDS.includes(priceId)
    const isEnterprise = priceId && EXECUTIONOS_ENTERPRISE_PRICE_IDS.includes(priceId)

    const supabase = createServiceClient()

    if (!active) {
      await setOrganizationFeatures(supabase, organizationId, {
        audit_export: false,
        economic_weight: false,
        drift_alerts: false,
        extended_history: false,
        sla_priority: false,
      })
      return NextResponse.json({ ok: true }, { status: 200 })
    }

    if (isEnterprise) {
      await setOrganizationFeatures(supabase, organizationId, {
        audit_export: true,
        economic_weight: true,
        drift_alerts: true,
        extended_history: true,
        sla_priority: true,
      })
    } else if (isGrowth) {
      await setOrganizationFeatures(supabase, organizationId, {
        audit_export: true,
        economic_weight: true,
        drift_alerts: false,
        extended_history: false,
        sla_priority: false,
      })
    }

    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (e) {
    console.error('[Stripe Internal Billing] Failed:', e)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
