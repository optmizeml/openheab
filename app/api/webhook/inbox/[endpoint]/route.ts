/**
 * OPERATIONS INBOX LAYER - Webhook Ingestion Endpoint
 */

import { NextRequest, NextResponse } from 'next/server'
import { ingestFromWebhook } from '@/lib/inbox/ingestion'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(
  request: NextRequest,
  { params }: { params: { endpoint: string } }
) {
  try {
    const endpointPath = params.endpoint
    const payload = await request.json()

    // Verify webhook secret
    const authHeader = request.headers.get('authorization')
    const supabase = await createClient()

    const { data: endpoint } = await supabase
      .from('webhook_ingestion_endpoints')
      .select('*')
      .eq('endpoint_path', endpointPath)
      .eq('enabled', true)
      .single()

    if (!endpoint) {
      return NextResponse.json(
        { success: false, error: 'Webhook endpoint not found' },
        { status: 404 }
      )
    }

    // Verify secret token
    if (authHeader !== `Bearer ${endpoint.secret_token}`) {
      return NextResponse.json(
        { success: false, error: 'Invalid webhook secret' },
        { status: 401 }
      )
    }

    const itemId = await ingestFromWebhook(endpoint.organization_id, endpointPath, payload)

    return NextResponse.json({
      success: true,
      itemId,
    })
  } catch (error) {
    console.error('Failed to ingest webhook:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
