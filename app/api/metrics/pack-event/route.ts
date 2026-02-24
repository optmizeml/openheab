/**
 * V13.7 — Public pack event (viewed/copied). 10/min/IP. No echo of code or by.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getClientIP } from '@/lib/public/rate-limit'
import { validatePackCode, recordPackEvent } from '@/lib/v13_7/pack-engine'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'
import { validateCreatorCode } from '@/lib/v13_6/creator-codes'
import { shouldCountEvent } from '@/lib/v13_8/anti-gaming'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

const RATE = 10
const WINDOW_MS = 60 * 1000
const store = new Map<string, { count: number; resetAt: number }>()
const EVENT_ALLOWLIST = ['viewed', 'copied', 'installed', 'install_failed'] as const

function checkRateLimit(request: NextRequest): { allowed: boolean; retryAfter?: number } {
  const ip = getClientIP(request) ?? 'unknown'
  const now = Date.now()
  const entry = store.get(ip)
  if (!entry || entry.resetAt < now) {
    store.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return { allowed: true }
  }
  if (entry.count >= RATE) {
    return { allowed: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) }
  }
  entry.count++
  store.set(ip, entry)
  return { allowed: true }
}

export async function POST(request: NextRequest) {
  const limit = checkRateLimit(request)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: limit.retryAfter ? { 'Retry-After': String(limit.retryAfter) } : undefined }
    )
  }

  const body = (await request.json().catch(() => ({}))) as { code?: string; event_type?: string; by?: string }
  const code = typeof body.code === 'string' ? body.code.trim() : ''
  const eventType = typeof body.event_type === 'string' ? body.event_type : ''
  const by = typeof body.by === 'string' ? body.by.trim() : null

  if (!code || !validatePackCode(code)) {
    return NextResponse.json({ ok: true })
  }
  if (!EVENT_ALLOWLIST.includes(eventType as (typeof EVENT_ALLOWLIST)[number])) {
    return NextResponse.json({ ok: true })
  }

  const ip = getClientIP(request) ?? 'unknown'
  const userAgent = request.headers.get('user-agent')
  if (!shouldCountEvent(ip, userAgent, eventType, code)) {
    const out = { ok: true }
    assertNoLeak(out)
    return NextResponse.json(sanitizeResponse(out))
  }

  const refCode = by && validateCreatorCode(by) ? by : null
  const supabase = await createClient()
  await recordPackEvent(supabase, {
    pack_code: code,
    event_type: eventType as (typeof EVENT_ALLOWLIST)[number],
    org_id_hash: null,
    ref_code: refCode,
  })

  const out = { ok: true }
  assertNoLeak(out)
  return NextResponse.json(sanitizeResponse(out))
}
