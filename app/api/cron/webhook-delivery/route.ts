/**
 * ATTESTATION & ENFORCEMENT LAYER - Webhook Delivery CRON
 * 
 * Retries failed webhook deliveries
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { deliverWebhookEvent } from '@/lib/attestation/webhook-delivery'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  // Verify CRON secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await createClient()

  try {
    // Get pending and retrying deliveries
    const { data: deliveries } = await supabase
      .from('webhook_deliveries')
      .select('id, subscription_id, event_type, payload')
      .in('status', ['pending', 'retrying'])
      .or('next_retry_at.is.null,next_retry_at.lte.' + new Date().toISOString())
      .limit(50)

    if (!deliveries || deliveries.length === 0) {
      return NextResponse.json({ success: true, message: 'No deliveries to process' })
    }

    const results: Record<string, any> = {}

    for (const delivery of deliveries) {
      try {
        await deliverWebhookEvent(
          delivery.subscription_id,
          delivery.event_type as any,
          delivery.payload as any
        )
        results[delivery.id] = { success: true }
      } catch (error) {
        results[delivery.id] = {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        }
      }
    }

    return NextResponse.json({
      success: true,
      processed: deliveries.length,
      results,
    })
  } catch (error) {
    console.error('Webhook Delivery CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
