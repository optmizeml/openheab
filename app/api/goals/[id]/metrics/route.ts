export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { logger, generateRequestId, getRequestContext } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Get Goal Metrics API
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
      logger.warn('Unauthorized metrics request', { ...context, requestId, goalId })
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
      logger.warn('Goal not found for metrics', { ...context, requestId, goalId, error: goalError })
      return NextResponse.json(
        createApiError(ErrorCodes.NOT_FOUND, 'Goal not found', undefined, requestId, 404).toJSON(),
        { status: 404 }
      )
    }

    // Get metrics
    const { data: metrics, error: metricsError } = await supabase
      .from('outcome_metrics')
      .select('*')
      .eq('goal_id', goalId)
      .order('updated_at', { ascending: false })

    if (metricsError) {
      logger.error('Failed to fetch metrics', metricsError, { ...context, requestId, goalId })
      return NextResponse.json(
        createApiError(ErrorCodes.INTERNAL_ERROR, `Failed to fetch metrics: ${metricsError.message}`, undefined, requestId, 500).toJSON(),
        { status: 500 }
      )
    }

    logger.debug('Metrics fetched', { ...context, requestId, goalId, count: metrics?.length || 0 })

    // Return metrics or empty array (UI handles empty state)
    return NextResponse.json({ ok: true, metrics: metrics || [], requestId })
  } catch (error: any) {
    logger.error('Error fetching metrics', error, { ...context, requestId, goalId })
    return NextResponse.json(
      createApiError(ErrorCodes.INTERNAL_ERROR, error.message || 'Failed to fetch metrics', undefined, requestId, 500).toJSON(),
      { status: 500 }
    )
  }
}
