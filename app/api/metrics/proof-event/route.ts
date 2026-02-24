/**
 * V13 — Proof page event tracking. No org_id, no PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'

const PUBLIC_SENTINEL = createHash('sha256').update('v13-proof-public').digest('hex').slice(0, 16)

const ALLOWED = ['proof_page_viewed', 'proof_share_clicked', 'proof_landing_click'] as const

export const ROUTE_CLASS = 'PUBLIC' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({})) as { eventType?: string; executionEventId?: string }
    const eventType = body.eventType
    if (!eventType || !ALLOWED.includes(eventType as (typeof ALLOWED)[number])) {
      return NextResponse.json({ error: 'Invalid event type' }, { status: 400 })
    }

    const service = createServiceClient()
    try {
      await service
        .from('growth_events')
        .insert({
          org_id_hash: PUBLIC_SENTINEL,
          event_type: eventType,
          created_at: new Date().toISOString(),
        })
    } catch {
      // best-effort
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
