/**
 * PHASE 1 & 2 & 5: Track user events
 */

import { NextRequest, NextResponse } from 'next/server'
import { trackEvent } from '@/lib/analytics/events'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { event, sessionId, userId, metadata } = body
    
    if (!event || !sessionId) {
      return NextResponse.json(
        { error: 'event and sessionId required' },
        { status: 400 }
      )
    }
    
    await trackEvent(event, sessionId, userId, metadata)
    
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Failed to track event:', error)
    return NextResponse.json(
      { error: 'Failed to track event' },
      { status: 500 }
    )
  }
}
