/**
 * PHASE 3: Monitor Check Cron Job
 * 
 * Checks monitors (KPIs, events) and triggers escalations
 */

import { NextRequest, NextResponse } from 'next/server'
import { checkMonitors } from '@/lib/executeos/scheduler'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await checkMonitors()

    return NextResponse.json({
      message: 'Monitors checked',
      checked: result.checked,
      triggered: result.triggered,
      results: result.results,
    })
  } catch (error: any) {
    console.error('Error checking monitors:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
