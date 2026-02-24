/**
 * TRUST INFRASTRUCTURE LAYER - Undo Action API
 * 
 * PHASE 2: Execute reversal for an action
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { attemptReversal } from '@/lib/trust/action-records'
import { trackEvent } from '@/lib/analytics/events'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const body = await request.json()
    const { actionId } = body

    if (!actionId) {
      return NextResponse.json(
        { error: 'actionId required' },
        { status: 400 }
      )
    }

    const result = await attemptReversal(actionId, userId)

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to undo action' },
        { status: 400 }
      )
    }

    // Track undo event
    await trackEvent('action_undone', `session_${userId}`, userId, {
      actionId,
    })

    // TODO: Trigger actual reversal execution
    // This would create a new run to execute the reversal path

    return NextResponse.json({
      success: true,
      message: 'Reversal initiated. We\'ll confirm when it\'s complete.',
    })
  } catch (error: any) {
    console.error('Error undoing action:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
