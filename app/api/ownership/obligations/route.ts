/**
 * PERMANENT OWNERSHIP LAYER - Obligations API
 * 
 * PHASE 2: Get user obligations with consumer-friendly status
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getUserObligations } from '@/lib/ownership/obligation-memory'
import { getAnticipatedWork } from '@/lib/ownership/anticipation-engine'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const obligations = await getUserObligations(userId)
    const anticipated = await getAnticipatedWork(userId)

    // Map obligations to consumer-friendly format
    const mapped = obligations.map((obligation) => {
      const anticipatedWork = anticipated.find((a) => a.obligationId === obligation.id)

      let status: 'watching' | 'handled_automatically' | 'will_check' | 'waiting_for_next_cycle' = 'watching'

      if (anticipatedWork) {
        switch (anticipatedWork.status) {
          case 'already_watching':
            status = 'watching'
            break
          case 'will_check':
            status = 'will_check'
            break
          case 'needs_attention':
            status = 'watching'
            break
        }
      } else if (!obligation.nextExpectedAt) {
        status = 'waiting_for_next_cycle'
      } else {
        status = 'will_check'
      }

      return {
        id: obligation.id,
        title: obligation.title,
        category: obligation.category,
        recurrence: obligation.recurrence,
        nextExpectedAt: obligation.nextExpectedAt?.toISOString(),
        status,
      }
    })

    return respond(
      buildState({
        subject: { type: 'obligations', fingerprint: userId },
        state: 'list',
        proof: { chain_proof: { obligations: mapped, count: mapped.length } },
      })
    )
  } catch (error: any) {
    console.error('Error fetching obligations:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}
