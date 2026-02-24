/**
 * OPERATIONAL EXPECTATION ENGINE — Expected State Endpoint
 * GET /api/state/expect/:subjectType/:subjectFingerprint
 * Returns predicted upcoming state as OperationalState.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getOrganizationAccuracy, isSafeToPrepare } from '@/lib/expectation/accuracy'
import { calculatePreparationWindow } from '@/lib/expectation/accuracy'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ subjectType: string; subjectFingerprint: string }> }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const { subjectType, subjectFingerprint } = await params
    const searchParams = request.nextUrl.searchParams
    const organizationId = searchParams.get('organization_id')

    if (!organizationId) {
      return respondError('Missing organization_id', 400)
    }

    const subject = { type: subjectType, fingerprint: subjectFingerprint }

    // Get expected states
    const { data: expectedStates } = await supabase
      .from('expected_states')
      .select('*')
      .eq('subject_type', subjectType)
      .eq('subject_fingerprint', subjectFingerprint)
      .eq('invalidated', false)
      .gt('expected_at', new Date().toISOString())
      .order('expected_at', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (!expectedStates) {
      return respond(
        buildState({
          subject,
          state: 'unknown',
          proof: { chain_proof: { predicted_state: null, confidence: 0, safe_to_prepare: false } },
        })
      )
    }

    const expected = expectedStates as any
    const accuracy = await getOrganizationAccuracy(organizationId)
    const safeToPrepare = await isSafeToPrepare({
      organizationId,
      confidence: parseFloat(expected.confidence),
    })
    const preparationWindow = calculatePreparationWindow(expected.expected_at)

    return respond(
      buildState({
        subject,
        state: expected.predicted_state ?? 'unknown',
        effective_at: expected.expected_at,
        proof: {
          chain_proof: {
            confidence: parseFloat(expected.confidence),
            reliability_score: accuracy.reliability_score,
            safe_to_prepare: safeToPrepare,
            preparation_window_seconds: preparationWindow,
            basis: expected.basis,
          },
        },
      })
    )
  } catch (e) {
    console.error('[Expected State] Get failed:', e)
    return respondError((e as Error).message, 500)
  }
}
