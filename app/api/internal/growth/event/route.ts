/**
 * V11 — Growth Event Tracking (Internal)
 * Tracks landing page events with no PII
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

function hashSessionId(sessionId: string): string {
  return createHash('sha256').update(sessionId).digest('hex').slice(0, 16)
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({})) as {
      event_type?: string
      source?: string
      ts?: string
    }

    if (!body.event_type) {
      return NextResponse.json({ error: 'event_type required' }, { status: 400 })
    }

    const service = createServiceClient()

    // Generate anonymous session ID (stored in memory only, no cookies)
    const sessionId = request.headers.get('x-session-id') || `anon-${Date.now()}-${Math.random().toString(36).substring(7)}`
    const sessionHash = hashSessionId(sessionId)

    // Record event (no PII, org_id_hash only if authenticated)
    // For anonymous landing page events, use a placeholder hash
    const anonymousHash = hashSessionId('anonymous')
    
    try {
      await service
        .from('growth_events')
        .insert({
          org_id_hash: anonymousHash, // Anonymous hash for landing page
          event_type: `${body.event_type}${body.source ? `_${body.source}` : ''}`,
          created_at: body.ts || new Date().toISOString(),
        })
    } catch {
      // Silently fail if table doesn't exist
    }

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[GrowthEvent]', e)
    return NextResponse.json({ ok: true }) // Always return success for analytics
  }
}
