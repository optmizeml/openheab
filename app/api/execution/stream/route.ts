export const dynamic = 'force-dynamic'
/**
 * Execution Progress Streaming API
 * 
 * PHASE A2: Replace polling with SSE for real-time execution updates
 * 
 * Streams execution progress for a specific goal/run
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { searchParams } = new URL(request.url)
  const goalId = searchParams.get('goalId')
  const runId = searchParams.get('runId')
  const since = searchParams.get('since') || new Date(Date.now() - 60000).toISOString() // Last minute
  const lastEventId = request.headers.get('Last-Event-ID')?.trim()

  if (!goalId) {
    return NextResponse.json(
      { error: 'goalId required', message: 'Execution stream requires goalId; subscription aborted.' },
      { status: 400 }
    )
  }

  const supabase = await createClient()

  let resumeAfter = new Date(since).getTime()
  if (lastEventId) {
    const { data: ev } = await supabase.from('execution_events').select('created_at').eq('id', lastEventId).single()
    if (ev?.created_at) resumeAfter = new Date(ev.created_at).getTime()
  }

  const initialLastEventTime = resumeAfter

  // Create a ReadableStream for SSE
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()
      let lastEventTime = initialLastEventTime
      let isActive = true

      // Send initial connection message (first byte fast for <150ms feel); include resume hint
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'connected', resumed: !!lastEventId })}\n\n`))
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({
        type: 'event',
        event: { kind: 'info', message: 'Starting…', data: { stream: true }, timestamp: new Date().toISOString() },
      })}\n\n`))

      let lastHeartbeat = Date.now()
      let lastStillWorking = 0
      // Operator Contract: UI must update at least every 2s while run is active (no freeze guarantee).
      const HEARTBEAT_MS = 2000
      const STILL_WORKING_AFTER_MS = 8000

      // Poll for events and stream them
      const pollInterval = setInterval(async () => {
        const now = Date.now()
        if (now - lastHeartbeat >= HEARTBEAT_MS) {
          lastHeartbeat = now
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'heartbeat', timestamp: new Date().toISOString() })}\n\n`))
        }
        if (!isActive) {
          clearInterval(pollInterval)
          return
        }

        try {
          // If run is active and no events for 8s, emit still_working (dedupe by last emit)
          if (goalId && runId) {
            const { data: goalRow } = await supabase.from('goals').select('status').eq('id', goalId).single()
            const runActive = goalRow && !['completed', 'paused', 'failed'].includes(goalRow.status)
            if (runActive && now - lastEventTime >= STILL_WORKING_AFTER_MS && now - lastStillWorking >= STILL_WORKING_AFTER_MS) {
              lastStillWorking = now
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'event', event: { kind: 'info', message: 'Still working…', data: { still_working: true, phase: 'execution' }, timestamp: new Date().toISOString() } })}\n\n`))
            }
          }

          // Fetch new events since last check
          const query = supabase
            .from('execution_events')
            .select('*')
            .gt('created_at', new Date(lastEventTime).toISOString())
            .order('created_at', { ascending: true })

          if (goalId) {
            query.eq('goal_id', goalId)
          }
          if (runId) {
            query.eq('run_id', runId)
          }

          const { data: events, error } = await query

          if (error) {
            console.error('Error fetching events:', error)
            return
          }

          if (events && events.length > 0) {
            for (const event of events) {
              const createdAt = (event as { created_at?: string }).created_at
              if (!createdAt) continue
              const eventCreated = new Date(createdAt).getTime()
              if (eventCreated <= lastEventTime) continue
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'event',
                event: {
                  id: (event as { id?: string }).id,
                  kind: (event as { kind?: string }).kind,
                  message: (event as { message?: string }).message,
                  data: (event as { data_json?: unknown; data?: unknown }).data_json ?? (event as { data?: unknown }).data ?? {},
                  timestamp: (event as { created_at?: string }).created_at,
                },
              })}\n\n`))
              lastEventTime = Math.max(lastEventTime, eventCreated)
            }
          }

          // Check if execution is complete
          if (goalId) {
            const { data: goal } = await supabase
              .from('goals')
              .select('status')
              .eq('id', goalId)
              .single()

            if (goal && ['completed', 'paused', 'failed'].includes(goal.status)) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'execution_complete',
                status: goal.status,
              })}\n\n`))
              isActive = false
              clearInterval(pollInterval)
              controller.close()
            }
          }
        } catch (error: any) {
          console.error('Error in execution stream:', error)
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'error',
            message: error.message || 'Stream error',
          })}\n\n`))
        }
      }, 1000) // Poll every 1 second

      // Cleanup on client disconnect
      request.signal.addEventListener('abort', () => {
        isActive = false
        clearInterval(pollInterval)
        controller.close()
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}
