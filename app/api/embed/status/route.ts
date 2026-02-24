/**
 * V11 — Embed Status Endpoint
 * GET /api/embed/status?ref=<executionEventId>
 * Returns: Verified / Stable / Drift detected + version
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'
export const revalidate = 60

// V12: Rate limit embed endpoint
const RATE_LIMIT_WINDOW_MS = 60000 // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 10

const rateLimitMap = new Map<string, { count: number; resetAt: number }>()

export async function GET(request: NextRequest) {
  // V12: Rate limit check
  const clientIp = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown'
  const now = Date.now()
  
  const rateLimitKey = `embed:${clientIp}`
  const rateLimit = rateLimitMap.get(rateLimitKey)
  
  if (rateLimit && rateLimit.resetAt > now) {
    if (rateLimit.count >= RATE_LIMIT_MAX_REQUESTS) {
      return NextResponse.json(
        { error: 'Rate limit exceeded' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((rateLimit.resetAt - now) / 1000)) } }
      )
    }
    rateLimit.count++
  } else {
    rateLimitMap.set(rateLimitKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
  }
  
  // Cleanup old entries
  if (rateLimitMap.size > 1000) {
    for (const [key, value] of rateLimitMap.entries()) {
      if (value.resetAt < now) {
        rateLimitMap.delete(key)
      }
    }
  }

  const searchParams = request.nextUrl.searchParams
  const ref = searchParams.get('ref')

  if (!ref) {
    return NextResponse.json({ error: 'ref parameter required' }, { status: 400 })
  }

  const { parseReference } = await import('@/lib/brand/reference-scheme')
  const parsed = parseReference(ref)
  if (!parsed) {
    return NextResponse.json({ error: 'Invalid ref format' }, { status: 400 })
  }
  const executionEventId = parsed.executionEventId

  const service = createServiceClient()

  // Get execution event (no org_id, no PII)
  const { data: event } = await service
    .from('execution_events')
    .select('execution_event_id, finality_level, created_at')
    .eq('execution_event_id', executionEventId)
    .maybeSingle()

  if (!event) {
    return NextResponse.json({
      status: 'not_found',
      version: 'v12',
    })
  }

  const evt = event as {
    execution_event_id: string
    finality_level: string
    created_at: string
  }

  // Determine status based on finality_level
  let status: 'verified' | 'stable' | 'drift_detected'
  if (evt.finality_level === 'irreversible') {
    status = 'verified'
  } else if (evt.finality_level === 'firm') {
    status = 'stable'
  } else {
    status = 'drift_detected'
  }

  return NextResponse.json(
    {
      status,
      version: 'v12',
      execution_event_id: evt.execution_event_id,
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=60',
      },
    }
  )
}
