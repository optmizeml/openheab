/**
 * STANDARD INTERFACE LAYER — State Stream Subscription
 * SUBSCRIBE /state/stream
 * External systems subscribe to OperationalState primitives and mirror them.
 * No workflow endpoints needed - just state changes.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return new Response('Unauthorized', { status: 401 })
  }

  const searchParams = request.nextUrl.searchParams
  const externalSystem = searchParams.get('external_system')
  const organizationId = searchParams.get('organization_id')
  const connectionId = `conn-${Date.now()}-${Math.random().toString(36).slice(2)}`

  if (!externalSystem || !organizationId) {
    return new Response('Missing external_system or organization_id', { status: 400 })
  }

  // Parse subscription filters
  const subjectTypes = searchParams.get('subject_types')?.split(',') ?? []
  const states = searchParams.get('states')?.split(',') ?? []
  const finalityLevels = searchParams.get('finality_levels')?.split(',') ?? []

  // Create subscription record
  await supabase.from('state_subscriptions').insert({
    organization_id: organizationId,
    external_system: externalSystem,
    connection_id: connectionId,
    subscription_filters: {
      subject_types: subjectTypes,
      states,
      finality_levels: finalityLevels,
    },
    active: true,
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hour TTL
  })

  // Create SSE stream
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()
      let lastSeenId: string | null = null
      let isActive = true

      // Send initial connection confirmation
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({
            type: 'connected',
            connection_id: connectionId,
            message: 'State subscription active',
          })}\n\n`
        )
      )

      // Heartbeat interval
      const heartbeatInterval = setInterval(() => {
        if (!isActive) {
          clearInterval(heartbeatInterval)
          return
        }
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'heartbeat', timestamp: new Date().toISOString() })}\n\n`))
          // Update heartbeat timestamp
          supabase
            .from('state_subscriptions')
            .update({ last_heartbeat_at: new Date().toISOString() })
            .eq('connection_id', connectionId)
            .then(() => {})
        } catch (error) {
          clearInterval(heartbeatInterval)
        }
      }, 30000) // 30 second heartbeat

      // Poll for new state transitions (via execution events)
      const pollInterval = setInterval(async () => {
        if (!isActive) {
          clearInterval(pollInterval)
          return
        }

        try {
          // Get new execution events (which represent state changes)
          // Get new execution events (which represent state changes)
          let query = supabase
            .from('execution_events')
            .select('*')
            .eq('organization_id', organizationId)
            .order('event_timestamp', { ascending: false })
            .limit(50)

          if (lastSeenId) {
            query = query.gt('id', lastSeenId)
          }

          const { data: events } = await query

          if (events && events.length > 0) {
            for (const event of events) {
              const e = event as any
              
              // Filter by subscription filters
              if (subjectTypes.length > 0 && !subjectTypes.includes(e.subject_type)) continue
              if (finalityLevels.length > 0 && !finalityLevels.includes(e.finality_level)) continue
              
              // Build OperationalState primitive
              const state = await buildOperationalState({
                organizationId,
                subjectType: e.subject_type,
                subjectFingerprint: e.subject_fingerprint,
              })
              
              if (state) {
                // SECTION 4: Track state mirroring for passive mode recommendation
                if (externalSystem && organizationId && state.finality === 'irreversible') {
                  try {
                    const { trackStateMirrored } = await import('@/lib/standard/passive-mode-autoconfig')
                    await trackStateMirrored({
                      organizationId,
                      externalSystem,
                      state,
                    })
                  } catch (e) {
                    console.warn('[State Subscribe] Failed to track state mirroring', e)
                  }
                }

                const message = {
                  type: 'state_change',
                  state, // SECTION 1: Canonical OperationalState primitive
                }
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(message)}\n\n`))
                lastSeenId = e.id
              }
            }
          }
        } catch (error) {
          console.error('[State Subscribe] Poll error:', error)
        }
      }, 2000) // Poll every 2 seconds

      // Cleanup on disconnect
      request.signal.addEventListener('abort', () => {
        isActive = false
        clearInterval(heartbeatInterval)
        clearInterval(pollInterval)
        supabase
          .from('state_subscriptions')
          .update({ active: false })
          .eq('connection_id', connectionId)
          .then(() => {})
        controller.close()
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
