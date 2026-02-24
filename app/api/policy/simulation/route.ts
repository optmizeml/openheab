/**
 * POLICY BRAIN - Simulation Preview API
 * 
 * PHASE 5: Show how policy would handle past cases
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { simulatePastCases } from '@/lib/policy/simulation-preview'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get('limit') || '5')

    const simulations = await simulatePastCases(userId, limit)

    return respond(
      buildState({
        subject: { type: 'policy_simulation', fingerprint: userId },
        state: 'list',
        proof: { chain_proof: { simulations, count: simulations.length } },
      })
    )
  } catch (error: any) {
    console.error('Error simulating past cases:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}
