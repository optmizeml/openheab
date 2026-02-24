/**
 * PHASE 2: Get exposure score
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { calculateExposureScore } from '@/lib/risk/exposure-score'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const score = await calculateExposureScore(userId)
  
  return NextResponse.json(score)
}
