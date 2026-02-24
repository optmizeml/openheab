export const dynamic = 'force-dynamic'
/**
 * Recent Events API
 * Returns recent execution events for daily summary
 */

import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { logger, generateRequestId, getRequestContext } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: Request) {
  const requestId = generateRequestId()
  const context = getRequestContext(request)

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      logger.warn('Unauthorized recent events request', { ...context, requestId })
      return NextResponse.json(
        createApiError(ErrorCodes.UNAUTHORIZED, 'Unauthorized', undefined, requestId, 401).toJSON(),
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const limit = Math.min(parseInt(searchParams.get('limit') || '6'), 50) // Cap at 50
    const userId = searchParams.get('userId') || user.id

    // Validate userId matches authenticated user (security)
    if (userId !== user.id) {
      logger.warn('User ID mismatch in recent events', { ...context, requestId, userId, user_id: user.id })
      return NextResponse.json(
        createApiError(ErrorCodes.UNAUTHORIZED, 'User ID mismatch', undefined, requestId, 403).toJSON(),
        { status: 403 }
      )
    }

    // Get all user goals
    const { data: goals, error: goalsError } = await supabase
      .from('goals')
      .select('id')
      .eq('user_id', userId)

    if (goalsError) {
      logger.error('Failed to fetch user goals', goalsError, { ...context, requestId, userId })
      return NextResponse.json(
        createApiError(ErrorCodes.INTERNAL_ERROR, 'Failed to fetch goals', undefined, requestId, 500).toJSON(),
        { status: 500 }
      )
    }

    if (!goals || goals.length === 0) {
      logger.debug('No goals found for user', { ...context, requestId, userId })
      return NextResponse.json({ ok: true, events: [], requestId })
    }

    const goalIds = goals.map(g => g.id)

    // Get recent events across all goals
    const { data: events, error: eventsError } = await supabase
      .from('execution_events')
      .select('*')
      .in('goal_id', goalIds)
      .order('ts', { ascending: false })
      .limit(limit)

    if (eventsError) {
      logger.error('Failed to fetch events', eventsError, { ...context, requestId, goalIds })
      return NextResponse.json(
        createApiError(ErrorCodes.INTERNAL_ERROR, 'Failed to fetch events', undefined, requestId, 500).toJSON(),
        { status: 500 }
      )
    }

    logger.debug('Recent events fetched', { ...context, requestId, userId, count: events?.length || 0 })

    return NextResponse.json({ ok: true, events: events || [], requestId })
  } catch (error: any) {
    logger.error('Recent events error', error, { ...context, requestId })
    return NextResponse.json(
      createApiError(ErrorCodes.INTERNAL_ERROR, error.message || 'Failed to fetch recent events', undefined, requestId, 500).toJSON(),
      { status: 500 }
    )
  }
}
