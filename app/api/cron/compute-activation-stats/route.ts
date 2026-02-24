/**
 * PHASE 4: Cron job to compute activation stats hourly
 */

import { NextRequest, NextResponse } from 'next/server'
import { computeActivationStats } from '@/lib/analytics/funnel'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  // Verify cron secret (should be set in environment)
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  
  try {
    const stats = await computeActivationStats()
    return NextResponse.json({
      success: true,
      stats,
    })
  } catch (error) {
    console.error('Failed to compute activation stats:', error)
    return NextResponse.json(
      { error: 'Failed to compute stats' },
      { status: 500 }
    )
  }
}
