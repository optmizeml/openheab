/**
 * DERIVED REALITY LAYER — Query Derived State
 * External systems query this to know what state to store.
 * GET /api/state/query?organization_id=...&external_system=...&subject_type=...&subject_fingerprint=...&derived_state=...
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getDerivedState } from '@/lib/derived-reality/state-engine'
import { buildOperationalStateFromDerived } from '@/lib/standard/state-primitive'
import { respond, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const searchParams = request.nextUrl.searchParams
    const organizationId = searchParams.get('organization_id')
    const externalSystem = searchParams.get('external_system')
    const subjectType = searchParams.get('subject_type')
    const subjectFingerprint = searchParams.get('subject_fingerprint')
    const derivedState = searchParams.get('derived_state')

    if (!organizationId || !externalSystem || !subjectType || !subjectFingerprint || !derivedState) {
      return respondError('Missing required parameters', 400)
    }

    const state = await getDerivedState({
      organizationId,
      externalSystem,
      subjectType,
      subjectFingerprint,
      derivedState: derivedState as any,
    })

    if (!state) {
      return respondError('Derived state not found', 404)
    }

    const operational = buildOperationalStateFromDerived({
      subjectType,
      subjectFingerprint,
      state: state.derivedState,
      finality: state.finalityLevel,
      assumed: state.assumedState,
      effective_at: state.effectiveAt,
      proof: {
        chain_proof: { origin: state.origin, authoritative_proof: state.authoritativeProof },
        execution_event_id: (state.authoritativeProof as any)?.execution_event_id,
      },
    })
    return respond(operational)
  } catch (e) {
    console.error('[State Query] Failed:', e)
    return respondError((e as Error).message, 500)
  }
}
