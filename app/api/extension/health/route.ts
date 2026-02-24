/**
 * Extension Health API
 * 
 * PHASE 3: Health check endpoint for extension
 */

import { NextRequest, NextResponse } from 'next/server'
import { checkExtensionHealth, recordHeartbeat } from '@/lib/executeos/extension-health'
import { requireAuth } from '@/lib/api-utils/auth'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const user = authResult
    
    const health = await checkExtensionHealth(user.userId)
    
    return NextResponse.json(health)
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to check extension health' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const user = authResult
    const body = await request.json()
    const { sessionId } = body
    
    if (!sessionId) {
      return NextResponse.json(
        { error: 'sessionId is required' },
        { status: 400 }
      )
    }
    
    await recordHeartbeat(user.userId, sessionId)
    
    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to record heartbeat' },
      { status: 500 }
    )
  }
}
