/**
 * V13.8 — Public trending packs. 30/min/IP. Safe payload only.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getClientIP } from '@/lib/public/rate-limit'
import { getTrendingPacks } from '@/lib/v13_8/pack-trending'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

const RATE = 30
const WINDOW_MS = 60 * 1000
const store = new Map<string, { count: number; resetAt: number }>()
const TIMEFRAME_ALLOWLIST = ['today', 'week'] as const
const CATEGORY_ALLOWLIST = ['billing', 'email', 'support', 'dev', 'general'] as const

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

export async function GET(request: NextRequest) {
  const limit = checkRateLimit(request)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: limit.retryAfter ? { 'Retry-After': String(limit.retryAfter) } : undefined }
    )
  }

  const { searchParams } = new URL(request.url)
  const timeframeRaw = searchParams.get('timeframe')
  const timeframe = timeframeRaw && TIMEFRAME_ALLOWLIST.includes(timeframeRaw as (typeof TIMEFRAME_ALLOWLIST)[number])
    ? timeframeRaw
    : 'week'
  const categoryRaw = searchParams.get('category')
  const category = categoryRaw && CATEGORY_ALLOWLIST.includes(categoryRaw as (typeof CATEGORY_ALLOWLIST)[number])
    ? categoryRaw
    : undefined
  const page = Math.max(1, Math.min(10, Number(searchParams.get('page')) || 1))

  const supabase = await createClient()
  const { packs, has_more } = await getTrendingPacks(supabase, { timeframe, category, page })

  const payload = sanitizeResponse({ packs, page, has_more, timeframe })
  assertNoLeak(payload)
  return NextResponse.json(payload)
}
