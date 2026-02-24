/**
 * RELIANCE LAYER - Handshake API
 * PHASE 3: Standard handshake flow. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { processHandshake } from '@/lib/reliance/reliance-handshake'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request)
    if (!isAuthSuccess(auth)) return auth
    const { userId } = auth
    const body = await request.json()
    const { organizationId, subjectType, subjectReference, audience } = body

    if (!organizationId || !subjectType || !subjectReference || !audience) {
      return respondError('Missing required fields', 400)
    }

    const supabase = await createClient()
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .single()

    if (!member) {
      return respondError('Not authorized', 403)
    }

    const response = await processHandshake({
      organizationId,
      subjectType,
      subjectReference,
      audience,
    })

    return respond(
      buildState({
        subject: { type: subjectType, fingerprint: subjectReference },
        state: 'handshake_ok',
        proof: { chain_proof: response as unknown as Record<string, unknown> },
      })
    )
  } catch (error) {
    console.error('Failed to process handshake:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
