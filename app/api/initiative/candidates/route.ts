/**
 * INITIATIVE ENGINE - Candidates Endpoint. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { processPendingCandidates } from '@/lib/initiative/actionability-filter'
import { executeSilently } from '@/lib/initiative/silent-execution'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request)
    if (auth instanceof Response) return auth
    const { userId } = auth
    const supabase = await createClient()

    const searchParams = request.nextUrl.searchParams
    const status = searchParams.get('status') || 'pending'

    const { data, error } = await supabase
      .from('obligation_candidates')
      .select('*')
      .eq('user_id', userId)
      .eq('actionability_status', status)
      .order('detected_at', { ascending: false })
      .limit(50)

    if (error) throw error

    return respond(
      buildState({
        subject: { type: 'initiative_candidates', fingerprint: userId },
        state: 'list',
        proof: { chain_proof: { candidates: data || [] } },
      })
    )
  } catch (error) {
    console.error('Failed to get candidates:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request)
    if (auth instanceof Response) return auth
    const { userId } = auth
    const body = await request.json()
    const { action, candidateId } = body

    if (action === 'process') {
      await processPendingCandidates(userId)
      return respond(
        buildState({
          subject: { type: 'initiative_candidates', fingerprint: userId },
          state: 'processed',
          proof: { chain_proof: {} },
        })
      )
    }

    if (action === 'execute' && candidateId) {
      const result = await executeSilently(userId, candidateId)
      return respond(
        buildState({
          subject: { type: 'initiative_candidates', fingerprint: userId },
          state: 'executed',
          proof: { chain_proof: result as unknown as Record<string, unknown> },
        })
      )
    }

    return respondError('Invalid action', 400)
  } catch (error) {
    console.error('Failed to process candidates:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
