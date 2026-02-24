/**
 * PHASE 4: Webhook Handler for Billing Events
 */

import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { StripeAdapter } from '@/lib/billing/stripe-adapter'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2023-10-16',
})

export async function POST(request: NextRequest) {
  const signature = request.headers.get('stripe-signature')
  
  if (!signature) {
    return NextResponse.json({ error: 'No signature' }, { status: 400 })
  }

  const body = await request.text()
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!webhookSecret) {
    console.error('STRIPE_WEBHOOK_SECRET not configured')
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch (err: any) {
    console.error('Webhook signature verification failed:', err.message)
    return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 })
  }

  // Handle the event
  const adapter = new StripeAdapter()
  
  try {
    await adapter.handleWebhook({
      type: event.type,
      data: event.data as unknown as Record<string, unknown>,
    })
  } catch (error: any) {
    console.error('Error handling webhook:', error)
    // Still return 200 to prevent Stripe from retrying
    return NextResponse.json({ received: true, error: error.message })
  }

  return NextResponse.json({ received: true })
}
