/**
 * TRUST INFRASTRUCTURE LAYER - Reversible Actions API
 * 
 * PHASE 2: Get actions that can still be undone
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getReversibleActions } from '@/lib/trust/action-records'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const actions = await getReversibleActions(userId, 10)

    const mapped = actions.map((action) => ({
      id: action.id,
      actionDescription: action.actionDescription,
      performedAt: action.performedAt.toISOString(),
      reversalWindowMinutes: action.reversalWindowMinutes,
      expirationTime: action.reversalWindowMinutes
        ? new Date(action.performedAt.getTime() + action.reversalWindowMinutes * 60 * 1000).toISOString()
        : null,
    }))

    return respond(
      buildState({
        subject: { type: 'reversible_actions', fingerprint: userId },
        state: 'list',
        proof: { chain_proof: { actions: mapped, count: mapped.length } },
      })
    )
  } catch (error: any) {
    console.error('Error fetching reversible actions:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}
