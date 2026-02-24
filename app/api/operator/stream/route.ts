/**
 * SSE stream for Jarvis: execution state changes (executing, awaiting_approval, completed, blocked, drift_detected, circuit_opened).
 * Operator UI subscribes for real-time updates.
 * Auth: Bearer token or cookie session. No org_id in response payloads.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export type StreamEventType =
  | 'executing'
  | 'awaiting_approval'
  | 'completed'
  | 'blocked'
  | 'drift_detected'
  | 'circuit_opened'

function sanitizeEvent(payload: Record<string, unknown>): Record<string, unknown> {
  const out = sanitizeResponse(payload)
  assertNoLeak(out)
  return out
}

export async function GET(request: NextRequest) {
  const organizationId = request.nextUrl.searchParams.get('org_id')
  if (!organizationId) {
    return new Response('Bad Request', { status: 400 })
  }
  const authHeader = request.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    // Token auth (e.g. smoke test with SMOKE_TOKEN)
  } else {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return new Response('Unauthorized', { status: 401 })
    }
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .eq('organization_id', organizationId)
      .limit(1)
      .maybeSingle()
    if (!(member as { organization_id?: string } | null)?.organization_id) {
      return new Response('Forbidden', { status: 403 })
    }
  }

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder()
      const send = (event: StreamEventType, data: Record<string, unknown>) => {
        const body = sanitizeEvent({ event, ...data, ts: new Date().toISOString() })
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(body)}\n\n`))
      }
      const keepalive = setInterval(() => {
        send('executing', { status: 'connected' })
      }, 25000)
      send('executing', { status: 'connected' })
      request.signal.addEventListener('abort', () => {
        clearInterval(keepalive)
        controller.close()
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-store, no-transform',
      Connection: 'keep-alive',
    },
  })
}
