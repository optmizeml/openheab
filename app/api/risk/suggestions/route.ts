/**
 * PHASE 3: Get guard suggestions from risk signals
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getUnresolvedRiskSignals } from '@/lib/risk/passive-scan'
import { riskSignalToGuardSuggestion } from '@/lib/risk/guard-suggestions'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const signals = await getUnresolvedRiskSignals(userId)
  const suggestions = signals.map(riskSignalToGuardSuggestion)
  
  return NextResponse.json({
    suggestions,
  })
}
