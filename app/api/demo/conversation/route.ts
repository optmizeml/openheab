/**
 * Demo Conversation API
 * 
 * Uses the unified conversation handler with executionEnabled=false
 */

import { NextRequest, NextResponse } from 'next/server'
import { runConversationTurn } from '@/lib/executeos/conversation-handler'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const { message } = await request.json()

    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      )
    }

    // Run conversation turn with execution disabled (demo mode)
    const result = await runConversationTurn({
      message,
      executionEnabled: false, // Demo: no real execution
      userId: undefined, // Demo: no user
      runId: undefined, // Demo: no run tracking
    })

    return NextResponse.json(result)
  } catch (error: any) {
    console.error('Demo conversation error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to process conversation' },
      { status: 500 }
    )
  }
}
