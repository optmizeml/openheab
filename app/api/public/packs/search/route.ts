/**
 * V13.8 — Public pack search. Allowlist q only. 20/min/IP.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getClientIP } from '@/lib/public/rate-limit'
import { createServiceClient } from '@/lib/supabase/service'
import { listPacks } from '@/lib/v13_7/pack-engine'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

const RATE = 20
const WINDOW_MS = 60 * 1000
const store = new Map<string, { count: number; resetAt: number }>()

const Q_ALLOWLIST = ['billing', 'inbox', 'support', 'dev', 'solo', 'starter'] as const
const CATEGORY_ALLOWLIST = ['billing', 'email', 'support', 'dev', 'general'] as const

const Q_TO_CATEGORY: Record<string, string> = {
  billing: 'billing',
  inbox: 'email',
  support: 'support',
  dev: 'dev',
  solo: 'general',
  starter: 'general',
}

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
  const q = searchParams.get('q')?.toLowerCase().trim()
  if (!q || !Q_ALLOWLIST.includes(q as (typeof Q_ALLOWLIST)[number])) {
    return NextResponse.json({ error: 'Invalid search' }, { status: 400 })
  }
  const categoryParam = searchParams.get('category')
  const category = categoryParam && CATEGORY_ALLOWLIST.includes(categoryParam as (typeof CATEGORY_ALLOWLIST)[number])
    ? categoryParam
    : Q_TO_CATEGORY[q] ?? undefined
  const page = Math.max(1, Math.min(10, Number(searchParams.get('page')) || 1))

  const supabase = await createClient()
  const { packs, has_more } = await listPacks(supabase, { category, sort: 'popular', page })

  const payload = sanitizeResponse({ packs, page, has_more })
  assertNoLeak(payload)
  return NextResponse.json(payload)
}
