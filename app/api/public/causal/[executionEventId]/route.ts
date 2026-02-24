/**
 * CPG — Public causal chain. Cacheable; no auth; no org identity.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getCausalChain } from '@/lib/causality/engine'
import { getExecutionEvent } from '@/lib/anchor/event-identity'

export const dynamic = 'force-dynamic'
export const revalidate = 60

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  try {
    const { executionEventId } = await params
    if (!executionEventId) {
      return NextResponse.json({ error: 'Missing execution_event_id' }, { status: 400 })
    }

    const event = await getExecutionEvent(executionEventId)
    if (!event.exists || !event.event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    const supabase = createServiceClient()
    const chain = await getCausalChain(supabase, executionEventId)

    const ev = event.event as { execution_event_id: string; event_type?: string }
    return NextResponse.json({
      upstream: chain.upstream,
      event: { event_id: ev.execution_event_id, event_type: ev.event_type },
      downstream: chain.downstream,
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
      },
    })
  } catch (e) {
    return NextResponse.json({ error: 'Causal chain unavailable' }, { status: 500 })
  }
}
