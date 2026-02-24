/**
 * SIDECAR — Execution feed for extension (device token auth). Returns last 200 events for device's org.
 */

import { NextRequest, NextResponse } from 'next/server'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { createServiceClient } from '@/lib/supabase/service'
import { computeUndoToken } from '@/lib/execution/feed-writer'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

function getBearerToken(request: NextRequest): string | null {
  const auth = request.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  return auth.slice(7).trim()
}

export async function GET(request: NextRequest) {
  const token = getBearerToken(request)
  if (!token) {
    return NextResponse.json({ error: 'Missing or invalid Authorization' }, { status: 401 })
  }

  const payload = verifyDeviceToken(token)
  if (!payload) {
    return NextResponse.json({ error: 'Invalid or expired device token' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const { searchParams } = new URL(request.url)
  const since = searchParams.get('since')

  let query = supabase
    .from('execution_feed_events')
    .select('id, created_at, source_type, execution_event_id, run_id, intent_id, subject_type, subject_fingerprint, human_summary, machine_state, undo_until, status')
    .eq('organization_id', payload.orgId)
    .order('created_at', { ascending: false })
    .limit(200)

  if (since) {
    query = query.gte('created_at', since)
  }

  const { data: events, error } = await query

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const now = new Date().toISOString()
  const out = (events ?? []).map((e: Record<string, unknown>) => {
    const ev = { ...e }
    if (
      ev.status === 'pending' &&
      ev.undo_until &&
      String(ev.undo_until) > now
    ) {
      ev.undo_token = computeUndoToken(String(ev.id), payload.orgId)
    }
    return ev
  })

  return NextResponse.json({ events: out })
}
