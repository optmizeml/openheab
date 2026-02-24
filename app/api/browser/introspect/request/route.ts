/**
 * POST /api/browser/introspect/request
 * Creates a durable pending introspection request (DB). Idempotent: same user+url+task_id returns existing if not expired.
 * Body: { url?, runId?, taskId? }. Returns { requestId }.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  let body: { url?: string; runId?: string; taskId?: string } = {}
  try {
    const raw = await request.json()
    if (raw && typeof raw === 'object') {
      body = {
        url: typeof raw.url === 'string' ? raw.url : undefined,
        runId: typeof raw.runId === 'string' ? raw.runId : undefined,
        taskId: typeof raw.taskId === 'string' ? raw.taskId : undefined,
      }
    }
  } catch {
    // optional body
  }

  const supabase = await createClient()
  const now = new Date().toISOString()
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()

  // Idempotent: return existing pending request for same user+url+task_id if not expired
  if (body.url != null || body.taskId != null) {
    let q = supabase
      .from('browser_introspection_requests')
      .select('id')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .gt('expires_at', now)
    if (body.url != null) q = q.eq('url', body.url)
    if (body.taskId != null) q = q.eq('task_id', body.taskId)
    const { data: existing } = await q.order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (existing?.id) {
      return NextResponse.json({ requestId: existing.id })
    }
  }

  const { data: row, error } = await supabase
    .from('browser_introspection_requests')
    .insert({
      user_id: userId,
      url: body.url ?? null,
      run_id: body.runId ?? null,
      task_id: body.taskId ?? null,
      status: 'pending',
      expires_at: expiresAt,
    })
    .select('id')
    .single()

  if (error) {
    console.error('[introspect/request] insert error:', error)
    return NextResponse.json({ error: 'Failed to create request' }, { status: 500 })
  }

  return NextResponse.json({ requestId: row.id })
}
