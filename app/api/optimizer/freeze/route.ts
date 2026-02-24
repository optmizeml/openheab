/**
 * PHASE 7: Freeze/Unfreeze system (founder only)
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { freezeSystem, unfreezeSystem } from '@/lib/optimization/safety'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // TODO: Add founder check (only founders can freeze)
  
  const body = await request.json()
  const { freeze, reason } = body

  if (freeze) {
    await freezeSystem(userId, reason || 'Frozen by founder')
  } else {
    await unfreezeSystem(userId)
  }

  return NextResponse.json({ success: true })
}
