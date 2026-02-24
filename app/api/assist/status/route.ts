/**
 * V14 — Assist Mode: safe status for UI (no secrets)
 * Auth: Bearer device token.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

const ASSIST_GLOBAL_KILL = process.env.ASSIST_GLOBAL_KILL_SWITCH === 'true'

function getBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  return auth.slice(7).trim() || null
}

export async function GET(request: NextRequest) {
  if (ASSIST_GLOBAL_KILL) {
    return NextResponse.json(
      sanitizeResponse({ enabled: false, message: 'Assist is paused.' } as Record<string, unknown>),
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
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

    const supabase = createServiceClient()
    const { data: device } = await supabase
      .from('assist_devices')
      .select('platform, last_seen_at, is_disabled, allow_actions')
      .eq('device_id', payload.deviceId)
      .eq('org_id', payload.orgId)
      .maybeSingle()

    if (!device) {
      return NextResponse.json(
        sanitizeResponse({ error: 'Device not found.', error_code: 'DEVICE_NOT_FOUND' } as Record<string, unknown>),
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const d = device as { platform?: string; last_seen_at?: string | null; is_disabled?: boolean; allow_actions?: boolean }
    const out = sanitizeResponse({
      enabled: !d.is_disabled,
      watch_only: !d.allow_actions,
      platform: d.platform ?? 'unknown',
      last_seen_at: d.last_seen_at ?? null,
    } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 200, headers: { 'Cache-Control': 'no-store' } })
  } catch {
    const out = sanitizeResponse({ error: 'Unavailable.', error_code: 'SERVER_ERROR' } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
