/**
 * INITIATIVE ENGINE - Feed Endpoint. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getInitiativeFeed, getFeedSummary } from '@/lib/initiative/initiative-feed'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request)
    if (auth instanceof Response) return auth
    const { userId } = auth

    const searchParams = request.nextUrl.searchParams
    const limit = parseInt(searchParams.get('limit') || '50', 10)
    const summaryOnly = searchParams.get('summary') === 'true'

    if (summaryOnly) {
      const summary = await getFeedSummary(userId)
      return respond(
        buildState({
          subject: { type: 'initiative_feed', fingerprint: userId },
          state: 'summary',
          proof: { chain_proof: { summary } },
        })
      )
    }

    const feed = await getInitiativeFeed(userId, limit)
    return respond(
      buildState({
        subject: { type: 'initiative_feed', fingerprint: userId },
        state: 'list',
        proof: { chain_proof: { feed } },
      })
    )
  } catch (error) {
    console.error('Failed to get initiative feed:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
