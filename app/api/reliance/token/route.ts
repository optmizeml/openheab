/**
 * RELIANCE LAYER - Reliance Token API. PHASE 2. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { generateRelianceToken } from '@/lib/reliance/reliance-token'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request)
    if (!isAuthSuccess(auth)) return auth
    const { userId } = auth
    const body = await request.json()
    const { attestationId, audience, validityMinutes } = body

    if (!attestationId || !audience) {
      return respondError('attestationId and audience required', 400)
    }

    const supabase = await createClient()
    const { data: attestation } = await supabase
      .from('attestations')
      .select('organization_id')
      .eq('id', attestationId)
      .single()

    if (!attestation) {
      return respondError('Attestation not found', 404)
    }

    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', attestation.organization_id)
      .eq('user_id', userId)
      .single()

    if (!member) {
      return respondError('Not authorized', 403)
    }

    const { token, expiresAt } = await generateRelianceToken(
      attestation.organization_id,
      attestationId,
      audience,
      validityMinutes || 10
    )

    return respond(
      buildState({
        subject: { type: 'reliance_token', fingerprint: attestationId },
        state: 'issued',
        proof: { chain_proof: { token, expiresAt: expiresAt.toISOString() } },
      })
    )
  } catch (error) {
    console.error('Failed to generate reliance token:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
