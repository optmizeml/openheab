/**
 * POLICY BRAIN - Accept Suggestion API
 * 
 * PHASE 3: Accept policy suggestion
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { acceptPolicySuggestion } from '@/lib/policy/learning-adjustments'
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
    const { category, actionRule } = body

    if (!category || !actionRule) {
      return respondError('category and actionRule required', 400)
    }

    await acceptPolicySuggestion(userId, category as PolicyCategory, actionRule)

    return respond(
      buildState({
        subject: { type: 'policy_suggestion', fingerprint: userId },
        state: 'accepted',
        proof: { chain_proof: {} },
      })
    )
  } catch (error: any) {
    console.error('Error accepting suggestion:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}
