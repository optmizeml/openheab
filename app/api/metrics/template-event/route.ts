/**
 * V13.5 — Template events (viewed, copied, installed, install_failed). Public. Rate limit 10/min/IP.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getClientIP } from '@/lib/public/rate-limit'
import { getTemplateByCode, recordTemplateEvent } from '@/lib/v13_5/routine-template-engine'
import type { TemplateEventType } from '@/lib/v13_5/routine-template-engine'
import { validateCreatorCode } from '@/lib/v13_6/creator-codes'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

const TEMPLATE_EVENT_RATE = 10
const WINDOW_MS = 60 * 1000
const EVENT_ALLOWLIST: TemplateEventType[] = ['viewed', 'copied', 'installed', 'install_failed']
const store = new Map<string, { count: number; resetAt: number }>()

function checkTemplateEventRateLimit(request: NextRequest): { allowed: boolean; retryAfter?: number } {
  const ip = getClientIP(request) ?? 'unknown'
  const now = Date.now()
  const entry = store.get(ip)
  if (!entry || entry.resetAt < now) {
    store.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return { allowed: true }
  }
  if (entry.count >= TEMPLATE_EVENT_RATE) {
    return { allowed: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) }
  }
  entry.count++
  store.set(ip, entry)
  return { allowed: true }
}

export async function POST(request: NextRequest) {
  const limit = checkTemplateEventRateLimit(request)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: limit.retryAfter ? { 'Retry-After': String(limit.retryAfter) } : undefined }
    )
  }

  const body = (await request.json().catch(() => ({}))) as { code?: string; event_type?: string; by?: string }
  const code = typeof body.code === 'string' ? body.code.trim() : ''
  const rawEvent = body.event_type
  const eventType =
    typeof rawEvent === 'string' && EVENT_ALLOWLIST.includes(rawEvent as TemplateEventType)
      ? (rawEvent as TemplateEventType)
      : null
  const by = typeof body.by === 'string' ? body.by.trim() : ''
  const refCode = by && validateCreatorCode(by) ? by : null
  if (!code || !eventType || !/^[a-zA-Z0-9]{6,16}$/.test(code)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  const service = createServiceClient()
  const template = await getTemplateByCode(service, code)
  if (!template) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  await recordTemplateEvent(service, code, eventType, null, refCode)
  const out = sanitizeResponse({ ok: true })
  assertNoLeak(out)
  return NextResponse.json(out)
}
