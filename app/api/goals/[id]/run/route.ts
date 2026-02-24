export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { logger, generateRequestId, getRequestContext } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Get execution run details including plan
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
      logger.warn('Unauthorized run request', { ...context, requestId, goalId })
      return NextResponse.json(
        createApiError(ErrorCodes.UNAUTHORIZED, 'Unauthorized', undefined, requestId, 401).toJSON(),
        { status: 401 }
      )
    }

    // Get goal to verify ownership
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .select('id, user_id')
      .eq('id', goalId)
      .eq('user_id', user.id)
      .single()

    if (goalError || !goal) {
      logger.warn('Goal not found for run', { ...context, requestId, goalId, error: goalError })
      return NextResponse.json(
        createApiError(ErrorCodes.NOT_FOUND, 'Goal not found', undefined, requestId, 404).toJSON(),
        { status: 404 }
      )
    }

    // Get latest execution run
    const { data: run, error: runError } = await supabase
      .from('execution_runs')
      .select('*')
      .eq('goal_id', goalId)
      .order('started_at', { ascending: false })
      .limit(1)
      .single()

    if (runError || !run) {
      // Return empty plan if no run exists yet (goal just created)
      logger.debug('No run found for goal', { ...context, requestId, goalId })
      return NextResponse.json({
        ok: true,
        runId: null,
        executionPlan: [],
        status: 'pending',
        requestId,
      })
    }

    logger.debug('Run fetched', { ...context, requestId, goalId, runId: run.id })

    return NextResponse.json({
      ok: true,
      runId: run.id,
      executionPlan: run.execution_plan || [],
      status: run.status,
      startedAt: run.started_at,
      requestId,
      endedAt: run.ended_at,
    })
  } catch (error: any) {
    console.error('Error fetching execution run:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch execution run' },
      { status: 500 }
    )
  }
}
