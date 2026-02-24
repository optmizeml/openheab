export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { logger, generateRequestId, getRequestContext } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Get Goal Events API
 * Supports polling with ?sinceTs=timestamp query param
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const requestId = generateRequestId()
  const context = getRequestContext(request)
  const goalId = params.id

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      logger.warn('Unauthorized events request', { ...context, requestId, goalId })
      return NextResponse.json(
        createApiError(ErrorCodes.UNAUTHORIZED, 'Unauthorized', undefined, requestId, 401).toJSON(),
        { status: 401 }
      )
    }

    // Verify goal ownership
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .select('id')
      .eq('id', goalId)
      .eq('user_id', user.id)
      .single()

    if (goalError || !goal) {
      logger.warn('Goal not found for events', { ...context, requestId, goalId, error: goalError })
      return NextResponse.json(
        createApiError(ErrorCodes.NOT_FOUND, 'Goal not found', undefined, requestId, 404).toJSON(),
        { status: 404 }
      )
    }

    // Get since timestamp from query params (supports both 'since' and 'sinceTs')
    const { searchParams } = new URL(request.url)
    const since = searchParams.get('sinceTs') || searchParams.get('since')

    let query = supabase
      .from('execution_events')
      .select('*')
      .eq('goal_id', goalId)
      .order('ts', { ascending: false })
      .limit(100)

    // If since is provided, only get events after that timestamp
    if (since) {
      query = query.gt('ts', since)
    }

    const { data: events, error: eventsError } = await query

    if (eventsError) {
      logger.error('Failed to fetch events', eventsError, { ...context, requestId, goalId })
      return NextResponse.json(
        createApiError(ErrorCodes.INTERNAL_ERROR, `Failed to fetch events: ${eventsError.message}`, undefined, requestId, 500).toJSON(),
        { status: 500 }
      )
    }

    // Return events in chronological order (oldest first) for timeline
    const sortedEvents = (events || []).reverse()

    logger.debug('Events fetched', { ...context, requestId, goalId, count: sortedEvents.length })

    return NextResponse.json({ ok: true, events: sortedEvents, requestId })
  } catch (error: any) {
    logger.error('Error fetching events', error, { ...context, requestId, goalId })
    return NextResponse.json(
      createApiError(ErrorCodes.INTERNAL_ERROR, error.message || 'Failed to fetch events', undefined, requestId, 500).toJSON(),
      { status: 500 }
    )
  }
}
