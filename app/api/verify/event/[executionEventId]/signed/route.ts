/**
 * SIGNED PAYLOAD ENDPOINT — Public Verification
 * 
 * Returns signed payload for offline verification.
 */

import { notFound } from 'next/navigation'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export const dynamic = 'force-dynamic'
export const revalidate = 300

export async function GET(
  request: Request,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  const { executionEventId } = await params

  const eventResult = await getExecutionEvent(executionEventId)

  if (!eventResult.exists || !eventResult.event) {
    return notFound()
  }

  const event = eventResult.event

  if (!event.signed_payload) {
    return new Response('Signed payload not available', { status: 404 })
  }

  // Return signed payload as downloadable file
  return new Response(event.signed_payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="execution-event-${executionEventId}-signed.json"`,
      'Cache-Control': 'public, max-age=300',
    },
  })
}
