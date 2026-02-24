/**
 * V13 — Embed impression tracking. Rate limit 10/min/IP.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'

const PUBLIC_SENTINEL = createHash('sha256').update('v13-embed').digest('hex').slice(0, 16)
const RATE = 10
const WINDOW_MS = 60 * 1000

const ipCounts = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  let entry = ipCounts.get(ip)
  if (!entry) {
    ipCounts.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return true
  }
  if (now >= entry.resetAt) {
    entry = { count: 1, resetAt: now + WINDOW_MS }
    ipCounts.set(ip, entry)
    return true
  }
  if (entry.count >= RATE) return false
  entry.count++
  return true
}

export const ROUTE_CLASS = 'PUBLIC' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  try {
    const service = createServiceClient()
    try {
      await service
        .from('growth_events')
        .insert({
          org_id_hash: PUBLIC_SENTINEL,
          event_type: 'embed_impression',
          created_at: new Date().toISOString(),
        })
    } catch {
      // best-effort
    }
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
