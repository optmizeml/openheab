/**
 * GUARANTEE SYSTEM - Guarantee Suggestions API. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { compileGuaranteesFromBehavior, storeGuaranteeSuggestions, acceptGuaranteeSuggestion } from '@/lib/guarantee/guarantee-compiler'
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
      .from('guarantee_suggestions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', status)
      .order('created_at', { ascending: false })

    if (error) throw error

    return respond(
      buildState({
        subject: { type: 'guarantee_suggestions', fingerprint: userId },
        state: 'list',
        proof: { chain_proof: { suggestions: data || [] } },
      })
    )
  } catch (error) {
    console.error('Failed to get suggestions:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request)
    if (auth instanceof Response) return auth
    const { userId } = auth
    const body = await request.json()
    const { action, suggestionId } = body

    if (action === 'compile') {
      const suggestions = await compileGuaranteesFromBehavior(userId)
      await storeGuaranteeSuggestions(userId, suggestions)
      return respond(
        buildState({
          subject: { type: 'guarantee_suggestions', fingerprint: userId },
          state: 'compiled',
          proof: { chain_proof: { suggestionsCompiled: suggestions.length } },
        })
      )
    }

    if (action === 'accept' && suggestionId) {
      await acceptGuaranteeSuggestion(userId, suggestionId)
      return respond(
        buildState({
          subject: { type: 'guarantee_suggestions', fingerprint: userId },
          state: 'accepted',
          proof: { chain_proof: {} },
        })
      )
    }

    if (action === 'dismiss' && suggestionId) {
      const supabase = await createClient()
      await supabase
        .from('guarantee_suggestions')
        .update({ status: 'dismissed' })
        .eq('id', suggestionId)
        .eq('user_id', userId)
      return respond(
        buildState({
          subject: { type: 'guarantee_suggestions', fingerprint: userId },
          state: 'dismissed',
          proof: { chain_proof: {} },
        })
      )
    }

    return respondError('Invalid action', 400)
  } catch (error) {
    console.error('Failed to process suggestion:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
