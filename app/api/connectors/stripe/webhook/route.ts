/**
 * ExecutionOS v2.1/v2.3 — Stripe webhook via connector registry. Event ingestion only.
 */

import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { createServiceClient } from '@/lib/supabase/service'
import { ensureConnectorsRegistered, getConnector } from '@/lib/connectors/connector-registry'
import { ingestMappedEvent } from '@/lib/connectors/ingest-mapped-event'

export async function POST(request: NextRequest) {
  try {
    const stripeSignature = request.headers.get('stripe-signature')
    if (!stripeSignature) return NextResponse.json({ error: 'Missing signature' }, { status: 401 })

    const body = await request.text()
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
    if (!webhookSecret) return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 })

    const stripe = await import('stripe')
    const stripeClient = new stripe.default(process.env.STRIPE_SECRET_KEY || '')
    let event: Stripe.Event
    try {
      event = stripeClient.webhooks.constructEvent(body, stripeSignature, webhookSecret)
    } catch {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    const { isWebhookIngestionAllowed } = await import('@/lib/resilience/webhook-circuit')
    if (!isWebhookIngestionAllowed()) {
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 })
    }

    const supabase = createServiceClient()
    const { isReplay, hashEventPayload } = await import('@/lib/connectors/webhook-replay')
    const eventHash = hashEventPayload(event.id)
    if (await isReplay(supabase, 'stripe', eventHash)) {
      return NextResponse.json({ ok: true, duplicate: true }, { status: 200 })
    }

    await ensureConnectorsRegistered()
    const adapter = getConnector('stripe')
    if (!adapter) return NextResponse.json({ error: 'Connector not available' }, { status: 500 })

    const mapped = adapter.mapEvent(event)
    if (!mapped) {
      return NextResponse.json({ ok: true, skipped: true, reason: 'Event type not mapped' }, { status: 200 })
    }

    const orgId = process.env.STRIPE_ORGANIZATION_ID ?? undefined
    await ingestMappedEvent(supabase, mapped, adapter.profileType, {
      organizationId: orgId,
      recordStripeWebhook: !!orgId,
    })

    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (e) {
    console.error('[Stripe Webhook] Failed:', e)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
