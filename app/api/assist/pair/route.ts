/**
 * V14 — Assist Mode: exchange pairing code for device token
 * Internal: no auth on this route; code is single-use.
 * Responses sanitized; never echo code or token in logs.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { signDeviceToken } from '@/lib/sidecar/device-token'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'
import { checkAssistRateLimit, getClientIP } from '@/lib/assist/rate-limit'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

const ASSIST_GLOBAL_KILL = process.env.ASSIST_GLOBAL_KILL_SWITCH === 'true'

export async function POST(request: NextRequest) {
  if (ASSIST_GLOBAL_KILL) {
    return NextResponse.json(
      sanitizeResponse({ error: 'Assist is paused.', error_code: 'ASSIST_DISABLED' } as Record<string, unknown>),
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  try {
    const ip = getClientIP(request)
    const rl = await checkAssistRateLimit(request, null, 'pair')
    if (!rl.allowed) {
      const out = sanitizeResponse({ error: 'Too many requests.', error_code: 'RATE_LIMITED' } as Record<string, unknown>)
      assertNoLeak(out)
      return NextResponse.json(out, { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds ?? 60), 'Cache-Control': 'no-store' } })
    }

    const body = await request.json().catch(() => ({}))
    const code = typeof body.code === 'string' ? body.code.trim().slice(0, 32) : null
    const deviceId = typeof body.device_id === 'string' ? body.device_id.trim().slice(0, 128) : null
    const platform = typeof body.platform === 'string' ? body.platform.trim().slice(0, 32) : 'unknown'

    if (!code || !deviceId) {
      const out = sanitizeResponse({ error: 'code and device_id required', error_code: 'VALIDATION_ERROR' } as Record<string, unknown>)
      assertNoLeak(out)
      return NextResponse.json(out, { status: 400, headers: { 'Cache-Control': 'no-store' } })
    }

    const supabase = createServiceClient()

    const { data: row, error: fetchError } = await supabase
      .from('assist_pairing_codes')
      .select('code, org_id, user_id, expires_at, used_at')
      .eq('code', code)
      .maybeSingle()

    if (fetchError || !row) {
      const out = sanitizeResponse({ error: 'Invalid or expired code.', error_code: 'INVALID_CODE' } as Record<string, unknown>)
      assertNoLeak(out)
      return NextResponse.json(out, { status: 404, headers: { 'Cache-Control': 'no-store' } })
    }

    if ((row as { used_at?: string | null }).used_at) {
      const out = sanitizeResponse({ error: 'Code already used.', error_code: 'CODE_USED' } as Record<string, unknown>)
      assertNoLeak(out)
      return NextResponse.json(out, { status: 410, headers: { 'Cache-Control': 'no-store' } })
    }

    const expiresAt = (row as { expires_at: string }).expires_at
    if (new Date(expiresAt) < new Date()) {
      const out = sanitizeResponse({ error: 'Code expired.', error_code: 'CODE_EXPIRED' } as Record<string, unknown>)
      assertNoLeak(out)
      return NextResponse.json(out, { status: 410, headers: { 'Cache-Control': 'no-store' } })
    }

    const orgId = (row as { org_id: string }).org_id
    const userId = (row as { user_id: string }).user_id

    await supabase
      .from('assist_pairing_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('code', code)

    const { data: existing } = await supabase
      .from('assist_devices')
      .select('id')
      .eq('device_id', deviceId)
      .maybeSingle()

    if (existing) {
      await supabase
        .from('assist_devices')
        .update({ org_id: orgId, user_id: userId, platform, last_seen_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('device_id', deviceId)
    } else {
      await supabase
        .from('assist_devices')
        .insert({ device_id: deviceId, org_id: orgId, user_id: userId, platform })
    }

    const deviceToken = signDeviceToken({ orgId, userId, deviceId })
    // Never echo pairing code or any request input; success returns only sanitized payload + access_token.
    const payload = sanitizeResponse({
      ok: true,
      device_id: deviceId,
      expires_in_seconds: 600,
    } as Record<string, unknown>)
    assertNoLeak(payload)
    const response = NextResponse.json({ ...payload, access_token: deviceToken }, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    })
    return response
  } catch {
    const out = sanitizeResponse({ error: 'Unavailable.', error_code: 'SERVER_ERROR' } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
