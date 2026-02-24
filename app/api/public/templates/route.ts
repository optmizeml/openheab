/**
 * V13.6 — Public template directory API. EVIDENCE_INFRA. Rate limit 30/min/IP.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getClientIP } from '@/lib/public/rate-limit'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

const TEMPLATES_RATE = 30
const WINDOW_MS = 60 * 1000
const PAGE_SIZE = 20
const store = new Map<string, { count: number; resetAt: number }>()

const CATEGORY_ALLOWLIST = ['email', 'billing', 'support', 'dev', 'deploy', 'general'] as const
const SORT_ALLOWLIST = ['popular', 'newest', 'reliable'] as const

function checkRateLimit(request: NextRequest): { allowed: boolean; retryAfter?: number } {
  const ip = getClientIP(request) ?? 'unknown'
  const now = Date.now()
  const entry = store.get(ip)
  if (!entry || entry.resetAt < now) {
    store.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return { allowed: true }
  }
  if (entry.count >= TEMPLATES_RATE) {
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
  const category = searchParams.get('category')
  const sort = searchParams.get('sort') ?? 'popular'
  const page = Math.max(1, Math.min(10, Number(searchParams.get('page')) || 1))

  const validCategory = category && CATEGORY_ALLOWLIST.includes(category as typeof CATEGORY_ALLOWLIST[number]) ? category : null
  const validSort = SORT_ALLOWLIST.includes(sort as typeof SORT_ALLOWLIST[number]) ? sort : 'popular'

  const service = createServiceClient()
  let query = service
    .from('routine_templates')
    .select('template_code, title, summary, schedule, category, required_system_category, share_count, install_count, quality_score, creator_code')
    .eq('is_listed', true)

  if (validCategory) {
    query = query.eq('category', validCategory)
  }

  if (validSort === 'popular') {
    query = query.order('install_count', { ascending: false }).order('share_count', { ascending: false })
  } else if (validSort === 'newest') {
    query = query.order('created_at', { ascending: false })
  } else if (validSort === 'reliable') {
    query = query.order('quality_score', { ascending: false }).order('install_count', { ascending: false })
  }

  const offset = (page - 1) * PAGE_SIZE
  query = query.range(offset, offset + PAGE_SIZE - 1)

  const { data: templates, error } = await query

  if (error) {
    return NextResponse.json({ error: 'Failed to load templates' }, { status: 500 })
  }

  const list = (templates ?? []) as Array<{
    template_code: string
    title: string
    summary: string
    schedule: string
    category: string
    required_system_category: string
    share_count: number
    install_count: number
    quality_score: number
    creator_code: string | null
  }>

  const hasMore = list.length === PAGE_SIZE

  const payload = sanitizeResponse({
    templates: list,
    page,
    has_more: hasMore,
  })
  assertNoLeak(payload)
  return NextResponse.json(payload)
}
