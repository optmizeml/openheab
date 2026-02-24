/**
 * PHASE 1 & 3: Cron job to analyze insights and create experiments
 */

import { NextRequest, NextResponse } from 'next/server'
import { analyzeAndCreateInsights } from '@/lib/optimization/insights'
import { processNewInsights, checkForWinners } from '@/lib/optimization/experiments'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  
  try {
    // PHASE 1: Analyze and create insights
    const insights = await analyzeAndCreateInsights()
    
    // PHASE 3: Process new insights and create experiments
    await processNewInsights()
    
    // PHASE 4: Check for winners
    await checkForWinners()
    
    return NextResponse.json({
      success: true,
      insightsCreated: insights.length,
    })
  } catch (error) {
    console.error('Failed to optimize activation:', error)
    return NextResponse.json(
      { error: 'Failed to optimize' },
      { status: 500 }
    )
  }
}
