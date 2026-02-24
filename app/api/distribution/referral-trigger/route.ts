/**
 * PHASE 3: Get referral trigger for user. Returns OperationalState.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { shouldShowReferralTrigger } from '@/lib/distribution/referral-triggers'
import { respond, buildState } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const trigger = await shouldShowReferralTrigger(userId)

  return respond(
    buildState({
      subject: { type: 'referral_trigger', fingerprint: userId },
      state: 'computed',
      proof: { chain_proof: { trigger } },
    })
  )
}
