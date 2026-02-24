/**
 * INITIATIVE ENGINE - Detection Endpoint. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { detectObligationCandidates } from '@/lib/initiative/obligation-detection'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request)
    if (auth instanceof Response) return auth
    const { userId } = auth

    const candidates = await detectObligationCandidates(userId)

    return respond(
      buildState({
        subject: { type: 'initiative_detect', fingerprint: userId },
        state: 'detected',
        proof: { chain_proof: { candidatesDetected: candidates.length, candidates } },
      })
    )
  } catch (error) {
    console.error('Failed to detect obligation candidates:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
