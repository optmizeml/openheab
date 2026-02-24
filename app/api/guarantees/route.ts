/**
 * GUARANTEE SYSTEM - Guarantees API. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getUserGuarantees, createGuarantee } from '@/lib/guarantee/guarantee-model'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request)
    if (auth instanceof Response) return auth
    const { userId } = auth

    const guarantees = await getUserGuarantees(userId)

    return respond(
      buildState({
        subject: { type: 'guarantees', fingerprint: userId },
        state: 'list',
        proof: { chain_proof: { guarantees } },
      })
    )
  } catch (error) {
    console.error('Failed to get guarantees:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request)
    if (auth instanceof Response) return auth
    const { userId } = auth
    const body = await request.json()

    const { type, description, scope, confidence, metadata } = body

    if (!type || !description || !scope) {
      return respondError('Missing required fields: type, description, scope', 400)
    }

    const guarantee = await createGuarantee(userId, {
      type,
      description,
      scope,
      confidence,
      metadata,
    })

    return respond(
      buildState({
        subject: { type: 'guarantees', fingerprint: userId },
        state: 'created',
        proof: { chain_proof: { guarantee } },
      })
    )
  } catch (error) {
    console.error('Failed to create guarantee:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
