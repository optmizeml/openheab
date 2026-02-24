export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import { logger } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Bulk Approve API
 * Approve multiple low-risk steps at once
 * Includes cap checks and safeguards
 */
export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID()
  const context = { route: '/api/goals/bulk-approve', requestId }

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      logger.warn('Unauthorized bulk approve attempt', { ...context })
      return NextResponse.json(
        createApiError(ErrorCodes.UNAUTHORIZED, 'Unauthorized', undefined, requestId, 401).toJSON(),
        { status: 401 }
      )
    }

    const { goalId, stepIds, riskLevel } = await request.json()

    if (!goalId || !Array.isArray(stepIds) || stepIds.length === 0) {
      return NextResponse.json(
        createApiError(ErrorCodes.VALIDATION_ERROR, 'goalId and stepIds array are required', undefined, requestId, 400).toJSON(),
        { status: 400 }
      )
    }

    // Only allow bulk approve for low-risk actions
    if (riskLevel && riskLevel !== 'low') {
      return NextResponse.json(
        createApiError(ErrorCodes.VALIDATION_ERROR, 'Bulk approve only allowed for low-risk actions', undefined, requestId, 400).toJSON(),
        { status: 400 }
      )
    }

    // Get user plan for cap checks
    const { data: plan } = await supabase
      .from('user_plans')
      .select('*')
      .eq('user_id', user.id)
      .single()

    const dailyExecCap = plan?.daily_exec_cap || 5

    // Get today's usage
    const today = new Date().toISOString().split('T')[0]
    const { data: usage } = await supabase
      .from('daily_execution_counts')
      .select('exec_count')
      .eq('user_id', user.id)
      .eq('date', today)
      .single()

    const currentExecCount = usage?.exec_count || 0
    const remainingCap = dailyExecCap - currentExecCount

    // Check if bulk approve would exceed cap
    if (stepIds.length > remainingCap) {
      return NextResponse.json(
        createApiError(ErrorCodes.RATE_LIMITED, `Bulk approve would exceed daily cap. ${remainingCap} remaining, ${stepIds.length} requested.`, undefined, requestId, 429).toJSON(),
        { status: 429 }
      )
    }

    // Verify goal ownership
    const { data: goal } = await supabase
      .from('goals')
      .select('user_id, status')
      .eq('id', goalId)
      .eq('user_id', user.id)
      .single()

    if (!goal) {
      return NextResponse.json(
        createApiError(ErrorCodes.NOT_FOUND, 'Goal not found', undefined, requestId, 404).toJSON(),
        { status: 404 }
      )
    }

    // Get execution run
    const { data: run } = await supabase
      .from('execution_runs')
      .select('id, status, metadata')
      .eq('goal_id', goalId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (!run) {
      return NextResponse.json(
        createApiError(ErrorCodes.NOT_FOUND, 'Execution run not found', undefined, requestId, 404).toJSON(),
        { status: 404 }
      )
    }

    // Approve all steps
    const approvedSteps = (run.metadata as any)?.approvedSteps || []
    const newApprovedSteps = [...approvedSteps, ...stepIds]

    await supabase
      .from('execution_runs')
      .update({
        metadata: {
          ...(run.metadata || {}),
          approvedSteps: newApprovedSteps,
        },
      })
      .eq('id', run.id)

    // Resume goal if paused
    if (goal.status === 'paused') {
      await supabase
        .from('goals')
        .update({ status: 'running' })
        .eq('id', goalId)
    }

    // Resume run if paused
    if (run.status === 'paused') {
      await supabase
        .from('execution_runs')
        .update({ status: 'running' })
        .eq('id', run.id)
    }

    // Emit bulk approval event
    await emitEvent(run.id, goalId, {
      kind: 'execution_resumed',
      message: `Bulk approved ${stepIds.length} step${stepIds.length !== 1 ? 's' : ''}`,
      data: {
        stepIds,
        approved: true,
        bulk: true,
      },
    })

    logger.info('Bulk approval completed', { ...context, goalId, stepCount: stepIds.length, userId: user.id })

    return NextResponse.json({ 
      ok: true, 
      approved: stepIds.length,
      remainingCap: remainingCap - stepIds.length,
      requestId 
    })
  } catch (error: any) {
    logger.error('Error in bulk approve', { ...context, error: error.message })
    return NextResponse.json(
      createApiError(ErrorCodes.INTERNAL_ERROR, error.message || 'Failed to bulk approve', undefined, requestId, 500).toJSON(),
      { status: 500 }
    )
  }
}
