/**
 * Dev Replay API
 * 
 * PHASE 0: Deterministic replay of turn traces
 */

import { NextRequest, NextResponse } from 'next/server'
import { getTurnTrace } from '@/lib/executeos/turn-trace'
import { runConversationTurn } from '@/lib/executeos/conversation-handler'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { requestId, seed } = body

    if (!requestId) {
      return NextResponse.json(
        { error: 'requestId is required' },
        { status: 400 }
      )
    }

    // Get original trace
    const trace = getTurnTrace(requestId)
    if (!trace) {
      return NextResponse.json(
        { error: 'Trace not found' },
        { status: 404 }
      )
    }

    // Replay with same input
    const result = await runConversationTurn({
      message: trace.input.message,
      executionEnabled: trace.input.executionEnabled,
      userId: trace.userId,
      runId: seed ? `replay_${seed}_${Date.now()}` : undefined,
    })

    return NextResponse.json({
      originalTrace: trace,
      replayResult: result,
      deterministic: !!seed,
    })
  } catch (error: any) {
    console.error('Failed to replay trace:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to replay trace' },
      { status: 500 }
    )
  }
}
