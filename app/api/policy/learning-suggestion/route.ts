/**
 * POLICY BRAIN - Learning Suggestion API
 * 
 * PHASE 3: Check if policy suggestion should be shown
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { shouldSuggestPolicyUpdate } from '@/lib/policy/learning-adjustments'
import type { PolicyCategory } from '@/lib/policy/user-policy'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const { searchParams } = new URL(request.url)
    const category = searchParams.get('category') as PolicyCategory

    if (!category) {
      return respondError('category required', 400)
    }

    const result = await shouldSuggestPolicyUpdate(userId, category)

    return respond(
      buildState({
        subject: { type: 'policy_suggestion', fingerprint: userId },
        state: result.shouldSuggest ? 'suggestion_available' : 'no_suggestion',
        proof: { chain_proof: { shouldSuggest: result.shouldSuggest, suggestion: result.suggestion } },
      })
    )
  } catch (error: any) {
    console.error('Error checking suggestion:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}
