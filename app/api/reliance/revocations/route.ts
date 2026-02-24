/**
 * RELIANCE LAYER - Revocation Stream API. PHASE 5. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { getRecentRevocations } from '@/lib/reliance/revocation-stream'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const sinceParam = request.nextUrl.searchParams.get('since')
    const since = sinceParam ? new Date(sinceParam) : new Date(Date.now() - 24 * 60 * 60 * 1000)

    const revocations = await getRecentRevocations(since)

    return respond(
      buildState({
        subject: { type: 'revocations', fingerprint: since.toISOString() },
        state: 'list',
        proof: { chain_proof: { revocations, since: since.toISOString() } },
      })
    )
  } catch (error) {
    console.error('Failed to get revocations:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
