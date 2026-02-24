/**
 * RELIANCE LAYER - Challenge API. PHASE 4. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { processChallenge } from '@/lib/reliance/challenge-mode'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { organizationId, challengerSystem, challengeType, challengeQuery } = body

    if (!organizationId || !challengerSystem || !challengeType) {
      return respondError('Missing required fields', 400)
    }

    const response = await processChallenge({
      organizationId,
      challengerSystem,
      challengeType,
      challengeQuery: challengeQuery || {},
    })

    return respond(
      buildState({
        subject: { type: 'reliance_challenge', fingerprint: organizationId },
        state: 'processed',
        proof: { chain_proof: response as unknown as Record<string, unknown> },
      })
    )
  } catch (error) {
    console.error('Failed to process challenge:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
