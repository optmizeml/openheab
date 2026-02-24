/**
 * POLICY BRAIN - Dismiss Suggestion API
 * 
 * PHASE 3: Dismiss policy suggestion
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { markSuggestionShown } from '@/lib/policy/learning-adjustments'
import type { PolicyCategory } from '@/lib/policy/user-policy'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const body = await request.json()
    const { category } = body

    if (!category) {
      return respondError('category required', 400)
    }

    await markSuggestionShown(userId, category as PolicyCategory)

    return respond(
      buildState({
        subject: { type: 'policy_suggestion', fingerprint: userId },
        state: 'dismissed',
        proof: { chain_proof: {} },
      })
    )
  } catch (error: any) {
    console.error('Error dismissing suggestion:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}
