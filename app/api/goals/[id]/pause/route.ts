export const dynamic = 'force-dynamic'
/**
 * Pause a goal execution
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import { logger, generateRequestId, getRequestContext } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(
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
      logger.warn('Unauthorized pause attempt', { ...context, requestId, goalId })
      return NextResponse.json(
        createApiError(ErrorCodes.UNAUTHORIZED, 'Unauthorized', undefined, requestId, 401).toJSON(),
        { status: 401 }
      )
    }

    // Get goal to verify ownership
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .select('*')
      .eq('id', goalId)
      .eq('user_id', user.id)
      .single()

    if (goalError || !goal) {
      logger.warn('Goal not found for pause', { ...context, requestId, goalId, error: goalError })
      return NextResponse.json(
        createApiError(ErrorCodes.NOT_FOUND, 'Goal not found', undefined, requestId, 404).toJSON(),
        { status: 404 }
      )
    }

    if (goal.status === 'paused') {
      // Idempotent: already paused
      return NextResponse.json({ ok: true, message: 'Goal already paused', requestId })
    }

    // Get latest run
    const { data: run } = await supabase
      .from('execution_runs')
      .select('*')
      .eq('goal_id', goalId)
      .order('started_at', { ascending: false })
      .limit(1)
      .single()

    const runId = run?.id || goalId

    // Emit pause event
    await emitEvent(runId, goalId, {
      kind: 'execution_paused',
      message: 'Execution paused by user',
      data: {
        reason: 'user_request',
        paused_at: new Date().toISOString(),
      },
    })

    // Update goal status
    const { error: updateError } = await supabase
      .from('goals')
      .update({
        status: 'paused',
        paused_at: new Date().toISOString(),
      })
      .eq('id', goalId)

    if (updateError) {
      logger.error('Failed to pause goal', updateError, { ...context, requestId, goalId })
      return NextResponse.json(
        createApiError(ErrorCodes.INTERNAL_ERROR, 'Failed to pause goal', undefined, requestId, 500).toJSON(),
        { status: 500 }
      )
    }

    // Update run status if exists
    if (run) {
      await supabase
        .from('execution_runs')
        .update({
          status: 'paused',
          ended_at: new Date().toISOString(),
        })
        .eq('id', run.id)
    }

    logger.info('Goal paused', { ...context, requestId, goalId, userId: user.id })

    return NextResponse.json({ ok: true, message: 'Goal paused', requestId })
  } catch (error: any) {
    logger.error('Error pausing goal', error, { ...context, requestId, goalId })
    return NextResponse.json(
      createApiError(ErrorCodes.INTERNAL_ERROR, error.message || 'Failed to pause goal', undefined, requestId, 500).toJSON(),
      { status: 500 }
    )
  }
}
