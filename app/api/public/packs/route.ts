/**
 * V13.7 — Public packs directory API. EVIDENCE_INFRA. Rate limit 30/min/IP.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getClientIP } from '@/lib/public/rate-limit'
import { listPacks } from '@/lib/v13_7/pack-engine'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

const PACKS_RATE = 30
const WINDOW_MS = 60 * 1000
const store = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(request: NextRequest): { allowed: boolean; retryAfter?: number } {
  const ip = getClientIP(request) ?? 'unknown'
  const now = Date.now()
  const entry = store.get(ip)
  if (!entry || entry.resetAt < now) {
    store.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return { allowed: true }
  }
  if (entry.count >= PACKS_RATE) {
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
  const category = searchParams.get('category') ?? null
  const sort = searchParams.get('sort') ?? 'popular'
  const page = Math.max(1, Math.min(10, Number(searchParams.get('page')) || 1))

  const supabase = await createClient()
  const { packs, has_more } = await listPacks(supabase, { category: category ?? undefined, sort, page })

  const payload = sanitizeResponse({ packs, page, has_more })
  assertNoLeak(payload)
  return NextResponse.json(payload)
}
