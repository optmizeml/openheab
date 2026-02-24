/**
 * V14 — Assist Mode: heartbeat to update last_seen_at
 * Auth: Bearer device token. Rate-limited per device.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'
import { checkAssistRateLimit } from '@/lib/assist/rate-limit'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

const ASSIST_GLOBAL_KILL = process.env.ASSIST_GLOBAL_KILL_SWITCH === 'true'

function getBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  return auth.slice(7).trim() || null
}

export async function POST(request: NextRequest) {
  if (ASSIST_GLOBAL_KILL) {
    return NextResponse.json(
      sanitizeResponse({ error: 'Assist is paused.', error_code: 'ASSIST_DISABLED' } as Record<string, unknown>),
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  try {
    const token = getBearerToken(request)
    if (!token) {
      return NextResponse.json(
        sanitizeResponse({ error: 'Missing or invalid Authorization.', error_code: 'UNAUTHORIZED' } as Record<string, unknown>),
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const payload = verifyDeviceToken(token)
    if (!payload) {
      return NextResponse.json(
        sanitizeResponse({ error: 'Invalid or expired credential.', error_code: 'UNAUTHORIZED' } as Record<string, unknown>),
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const rl = await checkAssistRateLimit(request, payload.deviceId, 'heartbeat')
    if (!rl.allowed) {
      const out = sanitizeResponse({ error: 'Too many requests.', error_code: 'RATE_LIMITED' } as Record<string, unknown>)
      assertNoLeak(out)
      return NextResponse.json(out, { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds ?? 60), 'Cache-Control': 'no-store' } })
    }

    const supabase = createServiceClient()
    const { data: device } = await supabase
      .from('assist_devices')
      .select('id, is_disabled')
      .eq('device_id', payload.deviceId)
      .eq('org_id', payload.orgId)
      .maybeSingle()

    if (!device || (device as { is_disabled?: boolean }).is_disabled) {
      return NextResponse.json(
        sanitizeResponse({ error: 'Device not found or disabled.', error_code: 'DEVICE_DISABLED' } as Record<string, unknown>),
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const now = new Date().toISOString()
    await supabase
      .from('assist_devices')
      .update({ last_seen_at: now, updated_at: now })
      .eq('device_id', payload.deviceId)

    await supabase.from('assist_events').insert({
      device_id: payload.deviceId,
      org_id_sentinel: 'org',
      event_type: 'heartbeat',
    })

    const out = sanitizeResponse({ ok: true } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 200, headers: { 'Cache-Control': 'no-store' } })
  } catch {
    const out = sanitizeResponse({ error: 'Unavailable.', error_code: 'SERVER_ERROR' } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
