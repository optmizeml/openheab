/**
 * Dev Performance Summary API
 * 
 * PHASE 1: Returns performance summary for dev panel
 */

import { NextResponse } from 'next/server'
import { getPerformanceSummary, getAllTraces } from '@/lib/executeos/performance-instrumentation'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET() {
  try {
    const summary = getPerformanceSummary()
    
    // Calculate average model calls
    const allTraces = getAllTraces()
    const totalModelCalls = allTraces.reduce((sum, t) => sum + (t.modelCalls?.length || 0), 0)
    const avgModelCalls = allTraces.length > 0 ? totalModelCalls / allTraces.length : 0
    
    return NextResponse.json({
      ...summary,
      avgModelCalls,
    })
  } catch (error: any) {
    console.error('Failed to get performance summary:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get performance summary' },
      { status: 500 }
    )
  }
}
