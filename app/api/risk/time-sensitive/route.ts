/**
 * PHASE 4: Get time-sensitive risks
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getTimeSensitiveRisks } from '@/lib/risk/time-sensitivity'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const risks = await getTimeSensitiveRisks(userId)
  
  return NextResponse.json({
    risks,
  })
}
