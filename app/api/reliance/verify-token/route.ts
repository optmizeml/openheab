/**
 * RELIANCE LAYER - Verify Token API. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { verifyRelianceToken } from '@/lib/reliance/reliance-token'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { token } = body

    if (!token) {
      return respondError('Token required', 400)
    }

    const result = await verifyRelianceToken(token)

    return respond(
      buildState({
        subject: { type: 'reliance_token', fingerprint: token.slice(0, 32) },
        state: result.valid ? 'valid' : 'invalid',
        proof: { chain_proof: { valid: result.valid, payload: result.payload, reason: result.reason } },
      })
    )
  } catch (error) {
    console.error('Failed to verify token:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
