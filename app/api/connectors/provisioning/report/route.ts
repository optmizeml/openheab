/**
 * ExecutionOS v2.1/v2.3 — Provisioning report via connector registry.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { ensureConnectorsRegistered, getConnector } from '@/lib/connectors/connector-registry'
import { ingestMappedEvent } from '@/lib/connectors/ingest-mapped-event'

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text()
    const body = JSON.parse(rawBody) as { subscription_id?: string; action?: string; organization_id?: string }
    const { organization_id } = body

    const { isWebhookIngestionAllowed } = await import('@/lib/resilience/webhook-circuit')
    if (!isWebhookIngestionAllowed()) {
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 })
    }

    const supabase = createServiceClient()
    const { isReplay, hashEventPayload } = await import('@/lib/connectors/webhook-replay')
    const eventHash = hashEventPayload(rawBody)
    if (await isReplay(supabase, 'provisioning', eventHash)) {
      return NextResponse.json({ ok: true, duplicate: true }, { status: 200 })
    }

    await ensureConnectorsRegistered()
    const adapter = getConnector('provisioning')
    if (!adapter) return NextResponse.json({ error: 'Connector not available' }, { status: 500 })

    const mapped = adapter.mapEvent(body)
    if (!mapped) {
      return NextResponse.json({ error: 'Missing subscription_id or action' }, { status: 400 })
    }
    await ingestMappedEvent(supabase, mapped, adapter.profileType, {
      organizationId: organization_id,
      recordProvisioningAdapter: !!organization_id,
    })

    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (e) {
    console.error('[Provisioning Report] Failed:', e)
    return NextResponse.json({ error: 'Report processing failed' }, { status: 500 })
  }
}
