/**
 * V5.2 — Track embed badge loaded. No PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

export const ROUTE_CLASS = 'PUBLIC' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({})) as { executionEventId?: string }
    if (!body.executionEventId) return NextResponse.json({ ok: true })
    
    // Get org_id from execution_event (public endpoint, no auth required)
    const service = createServiceClient()
    const { data: event } = await service
      .from('execution_events')
      .select('organization_id')
      .eq('execution_event_id', body.executionEventId)
      .maybeSingle()
    
    if (event?.organization_id) {
      await recordGrowthEvent(service, event.organization_id, 'embed_loaded')
    }
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: true })
  }
}
