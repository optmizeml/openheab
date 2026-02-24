/**
 * API endpoint for checking usage status
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { checkUsageStatus } from '@/lib/executeos/usage-limits'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const status = await checkUsageStatus(userId)
  
  return NextResponse.json({ status })
}
