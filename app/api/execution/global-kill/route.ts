export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import { logger, generateRequestId, getRequestContext } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * GLOBAL KILL SWITCH
 * Stops all running goals for the current user immediately
 * Critical safety feature for trust and control
 */
export async function POST(request: NextRequest) {
  const requestId = generateRequestId()
  const context = getRequestContext(request)

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    logger.warn('Unauthorized global kill attempt', { ...context, requestId })
    return NextResponse.json(
      createApiError(ErrorCodes.UNAUTHORIZED, 'Unauthorized', undefined, requestId, 401).toJSON(),
      { status: 401 }
    )
  }

  try {
    logger.info('Global kill switch activated', { ...context, requestId, userId: user.id })
    // Get all running goals for this user
    const { data: runningGoals, error: fetchError } = await supabase
      .from('goals')
      .select('id, type')
      .eq('user_id', user.id)
      .in('status', ['running', 'pending'])

    if (fetchError) {
      console.error('Error fetching running goals:', fetchError)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }

    if (!runningGoals || runningGoals.length === 0) {
      return NextResponse.json({ 
        message: 'No running goals to stop',
        stopped: 0 
      })
    }

    const stoppedGoals = []

    // Stop each goal
    for (const goal of runningGoals) {
      // Get latest run
      const { data: latestRun } = await supabase
        .from('execution_runs')
        .select('id')
        .eq('goal_id', goal.id)
        .order('started_at', { ascending: false })
        .limit(1)
        .single()

      const runId = latestRun?.id || goal.id

      // Track STOP ALL usage for telemetry
      const { incrementStopAllCount } = await import('@/lib/executeos/beta-telemetry')
      await incrementStopAllCount(user.id, goal.id, runId)

      // Emit global kill event
      await emitEvent(runId, goal.id, {
        kind: 'execution_paused',
        message: 'Execution stopped by global kill switch',
        data: {
          reason: 'user_emergency_stop',
          action: 'global_kill_switch',
          stopped_at: new Date().toISOString(),
        },
      }, user.id)

      // Update goal status
      await supabase
        .from('goals')
        .update({ 
          status: 'paused',
          paused_at: new Date().toISOString(),
        })
        .eq('id', goal.id)

      // Update run status
      if (latestRun) {
        await supabase
          .from('execution_runs')
          .update({ 
            status: 'paused',
            ended_at: new Date().toISOString(),
          })
          .eq('id', latestRun.id)
      }

      stoppedGoals.push(goal.id)
    }

    logger.info('Global kill completed', { ...context, requestId, userId: user.id, stoppedCount: stoppedGoals.length })

    return NextResponse.json({
      ok: true,
      message: `Stopped ${stoppedGoals.length} goal(s)`,
      stopped: stoppedGoals.length,
      goalIds: stoppedGoals,
      requestId,
    })
  } catch (error: any) {
    logger.error('Global kill switch error', error, { ...context, requestId, userId: user?.id })
    return NextResponse.json(
      createApiError(ErrorCodes.INTERNAL_ERROR, error.message || 'Internal server error', undefined, requestId, 500).toJSON(),
      { status: 500 }
    )
  }
}
