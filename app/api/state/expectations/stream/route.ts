/**
 * OPERATIONAL EXPECTATION ENGINE — Expectations Stream
 * GET /api/state/expectations/stream (SSE)
 * Streams upcoming expected states.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getOrganizationAccuracy, isSafeToPrepare } from '@/lib/expectation/accuracy'
import { calculatePreparationWindow } from '@/lib/expectation/accuracy'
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
  const organizationId = searchParams.get('organization_id')
  const subjectTypes = searchParams.get('subject_types')?.split(',') ?? []

  if (!organizationId) {
    return new Response('Missing organization_id', { status: 400 })
  }

  // Create SSE stream
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()
      let isActive = true

      // Send initial connection confirmation
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({
            type: 'connected',
            message: 'Expectations stream active',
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
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'heartbeat', timestamp: new Date().toISOString() })}\n\n`)
          )
        } catch (error) {
          clearInterval(heartbeatInterval)
        }
      }, 30000) // 30 second heartbeat

      // Poll for new expected states
      const pollInterval = setInterval(async () => {
        if (!isActive) {
          clearInterval(pollInterval)
          return
        }

        try {
          let query = supabase
            .from('expected_states')
            .select('*')
            .eq('organization_id', organizationId)
            .eq('invalidated', false)
            .gt('expected_at', new Date().toISOString())
            .order('expected_at', { ascending: true })
            .limit(50)

          if (subjectTypes.length > 0) {
            query = query.in('subject_type', subjectTypes)
          }

          const { data: expectedStates } = await query

          if (expectedStates && expectedStates.length > 0) {
            const accuracy = await getOrganizationAccuracy(organizationId)

            for (const expected of expectedStates) {
              const exp = expected as any
              const safeToPrepare = await isSafeToPrepare({
                organizationId,
                confidence: parseFloat(exp.confidence),
              })
              const preparationWindow = calculatePreparationWindow(exp.expected_at)

              const message = {
                type: 'expectation',
                subject: {
                  type: exp.subject_type,
                  fingerprint: exp.subject_fingerprint,
                },
                predicted_state: exp.predicted_state,
                confidence: parseFloat(exp.confidence),
                expected_at: exp.expected_at,
                reliability_score: accuracy.reliability_score,
                safe_to_prepare: safeToPrepare,
                preparation_window_seconds: preparationWindow,
                basis: exp.basis,
              }

              controller.enqueue(encoder.encode(`data: ${JSON.stringify(message)}\n\n`))
            }
          }
        } catch (error) {
          console.error('[Expectations Stream] Poll error:', error)
        }
      }, 5000) // Poll every 5 seconds

      // Cleanup on disconnect
      request.signal.addEventListener('abort', () => {
        isActive = false
        clearInterval(heartbeatInterval)
        clearInterval(pollInterval)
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
