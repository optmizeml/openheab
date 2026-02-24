/**
 * V13.8 — Public featured packs. 30/min/IP. Safe payload only. No reason.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getClientIP } from '@/lib/public/rate-limit'
import { createServiceClient } from '@/lib/supabase/service'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

const RATE = 30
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

  const service = createServiceClient()
  const { data: featured } = await service
    .from('pack_featured')
    .select('pack_code, featured_rank')
    .order('featured_rank', { ascending: true })
    .limit(6)
  const codes = (featured ?? []).map((r: { pack_code: string }) => r.pack_code)
  if (codes.length === 0) {
    const payload = sanitizeResponse({ packs: [] })
    assertNoLeak(payload)
    return NextResponse.json(payload)
  }
  const { data: defs } = await service
    .from('pack_definitions')
    .select('pack_code, title, summary, category, required_system_categories, install_count, share_count, installs_7d, shares_7d')
    .eq('is_listed', true)
    .in('pack_code', codes)
  const list = (defs ?? []) as Array<{
    pack_code: string
    title: string
    summary: string
    category: string
    required_system_categories: string[]
    install_count: number
    share_count: number
    installs_7d: number
    shares_7d: number
  }>
  const order = new Map(codes.map((c, i) => [c, i]))
  list.sort((a, b) => (order.get(a.pack_code) ?? 99) - (order.get(b.pack_code) ?? 99))
  const packs = list.map((p) => ({
    pack_code: p.pack_code,
    title: p.title,
    summary: p.summary,
    category: p.category,
    required_system_categories: p.required_system_categories,
    install_count: p.install_count ?? 0,
    share_count: p.share_count ?? 0,
    installs_7d: p.installs_7d ?? 0,
    shares_7d: p.shares_7d ?? 0,
  }))
  const payload = sanitizeResponse({ packs })
  assertNoLeak(payload)
  return NextResponse.json(payload)
}
