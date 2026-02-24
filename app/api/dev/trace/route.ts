export const dynamic = 'force-dynamic'
/**
 * Dev Trace API
 * 
 * PHASE 0: View and replay turn traces
 */

import { NextRequest, NextResponse } from 'next/server'
import { getAllTurnTraces, getTurnTrace, getLastTurnTraces, getTurnTracesByMode } from '@/lib/executeos/turn-trace'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const requestId = searchParams.get('requestId')
    const mode = searchParams.get('mode') as 'THINK' | 'PREPARE' | 'EXECUTE' | null
    const limit = parseInt(searchParams.get('limit') || '50')

    if (requestId) {
      // Get specific trace
      const trace = getTurnTrace(requestId)
      if (!trace) {
        return NextResponse.json({ error: 'Trace not found' }, { status: 404 })
      }
      return NextResponse.json(trace)
    }

    if (mode) {
      // Get traces by mode
      const traces = getTurnTracesByMode(mode)
      return NextResponse.json({ traces, count: traces.length })
    }

    // Get last N traces
    const traces = getLastTurnTraces(limit)
    return NextResponse.json({ traces, count: traces.length })
  } catch (error: any) {
    console.error('Failed to get traces:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get traces' },
      { status: 500 }
    )
  }
}
