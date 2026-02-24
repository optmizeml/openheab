/**
 * Execution Feed — SSE stream of new events (INTERNAL_UI).
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { respondError } from '@/lib/protocol/respond'
import { computeUndoToken } from '@/lib/execution/feed-writer'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

const POLL_MS = 2000

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return respondError('Unauthorized', 401)
  }

  const { id: organizationId } = await params

  const { data: orgMember } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('organization_id', organizationId)
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!orgMember) {
    return respondError('Organization not found or access denied', 403)
  }

  const { searchParams } = new URL(request.url)
  const since = searchParams.get('since') || new Date(0).toISOString()

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder()
      let lastAt = since

      const send = (data: unknown) => {
        controller.enqueue(enc.encode('data: ' + JSON.stringify(data) + '\n\n'))
      }

      const poll = async () => {
        try {
          const { data: rows } = await supabase
            .from('execution_feed_events')
            .select('id, created_at, source_type, execution_event_id, run_id, intent_id, subject_type, subject_fingerprint, human_summary, machine_state, undo_until, status')
            .eq('organization_id', organizationId)
            .gt('created_at', lastAt)
            .order('created_at', { ascending: true })
            .limit(50)

          const now = new Date().toISOString()
          for (const e of rows ?? []) {
            const ev = { ...e } as Record<string, unknown>
            if (
              ev.status === 'pending' &&
              ev.undo_until &&
              String(ev.undo_until) > now
            ) {
              ev.undo_token = computeUndoToken(String(ev.id), organizationId)
            }
            send(ev)
            lastAt = String(ev.created_at)
          }
        } catch (_) {}
      }

      await poll()
      const interval = setInterval(async () => {
        await poll()
      }, POLL_MS)

      request.signal.addEventListener('abort', () => {
        clearInterval(interval)
        controller.close()
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
