/**
 * Get User Plan API
 * 
 * PHASE 6: Returns user's current plan tier
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getUserPlan } from '@/lib/executeos/plans'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const { userId } = authResult

    const plan = await getUserPlan(userId)

    return NextResponse.json({
      planTier: plan.planTier,
      dailyEmailCap: plan.dailyEmailCap,
      dailyExecCap: plan.dailyExecCap,
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to get user plan' },
      { status: 500 }
    )
  }
}
