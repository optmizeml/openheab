export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { executeGoal, RunAlreadyActiveError, type GoalType } from '@/lib/executeos/engine'
import { logger, generateRequestId, getRequestContext } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import { isIntentEnvelope, validateEnvelopeForExecute } from '@/lib/executeos/intent-envelope'
import { persistIntentEnvelope } from '@/lib/executeos/persist-intent'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Execute Goal API
 * Single entry point for all goal execution.
 * Step 1: IntentEnvelope validation and persistence.
 */
export async function POST(request: NextRequest) {
  const requestId = generateRequestId()
  const context = getRequestContext(request)
  
  try {
    const auth = await requireAuth(request)
    if (auth instanceof NextResponse) return auth
    const userId = auth.userId

    const supabase = await createClient()

    const body = await request.json()
    const { goalType, input, intentEnvelope: rawEnvelope } = body

    // Step 1: Validate and persist IntentEnvelope when provided
    if (rawEnvelope && isIntentEnvelope(rawEnvelope)) {
      const validation = validateEnvelopeForExecute(rawEnvelope)
      if (!validation.ok) {
        return NextResponse.json(
          createApiError(ErrorCodes.VALIDATION_ERROR, validation.message, { code: validation.code }, requestId, 400).toJSON(),
          { status: 400 }
        )
      }
      try {
        await persistIntentEnvelope(supabase, userId, rawEnvelope)
      } catch (e) {
        logger.warn('Failed to persist intent_events', { ...context, requestId, error: (e as Error).message })
      }
      // STALE_CONTEXT: if source is widget/chip/command and threadId mismatches active context
      const needThread = ['widget', 'chip', 'command'].includes(rawEnvelope.source)
      if (needThread && rawEnvelope.threadId) {
        const { data: goal } = await supabase
          .from('goals')
          .select('id')
          .eq('id', rawEnvelope.threadId)
          .eq('user_id', userId)
          .single()
        if (!goal) {
          return NextResponse.json(
            createApiError(ErrorCodes.VALIDATION_ERROR, 'STALE_CONTEXT: thread does not match active context', { code: 'STALE_CONTEXT' }, requestId, 409).toJSON(),
            { status: 409 }
          )
        }
      }
      // NOT_RESUMABLE: runId provided but run not resumable
      if (rawEnvelope.runId) {
        const { data: run } = await supabase
          .from('execution_runs')
          .select('id, status')
          .eq('id', rawEnvelope.runId)
          .single()
        const resumable = run?.status === 'paused'
        if (!run || !resumable) {
          return NextResponse.json(
            createApiError(ErrorCodes.VALIDATION_ERROR, 'Run is not resumable', { code: 'NOT_RESUMABLE' }, requestId, 409).toJSON(),
            { status: 409 }
          )
        }
      }
    }
    
    // Check for duplicate intent (same intentText within last 5 minutes)
    const intentText = goalType === 'CUSTOM_EXECUTION' 
      ? (input.intentText || input.intent || '')
      : `Execute ${goalType} goal`
    
    if (intentText) {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString()
      const { data: recentGoals } = await supabase
        .from('goals')
        .select('id, intent_text, status, created_at')
        .eq('user_id', userId)
        .eq('intent_text', intentText)
        .gte('created_at', fiveMinutesAgo)
        .order('created_at', { ascending: false })
        .limit(1)
      
      if (recentGoals && recentGoals.length > 0) {
        const recentGoal = recentGoals[0]
        // If goal is still running or pending, return existing goal
        if (recentGoal.status === 'running' || recentGoal.status === 'pending') {
          // Track repeated instructions for telemetry
          const { incrementRepeatedInstructionsCount } = await import('@/lib/executeos/beta-telemetry')
          const { data: latestRun } = await supabase
            .from('execution_runs')
            .select('id')
            .eq('goal_id', recentGoal.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .single()
          if (latestRun) {
            await incrementRepeatedInstructionsCount(userId, recentGoal.id, latestRun.id)
          }
          
          logger.info('Duplicate intent detected, returning existing goal', { ...context, requestId, goalId: recentGoal.id })
          return NextResponse.json({
            goalId: recentGoal.id,
            runId: null, // Will be fetched from active run
            success: true,
            duplicate: true,
            message: 'I\'m already working on this. I\'ll continue with the existing task.',
          })
        }
      }
    }
    
    logger.info('Goal creation request', { ...context, requestId, userId, goalType })

    if (!goalType || !['GET_CLIENTS', 'APPLY_JOBS', 'RUN_SOCIAL', 'CUSTOM_EXECUTION'].includes(goalType)) {
      logger.warn('Invalid goal type', { ...context, requestId, goalType })
      return NextResponse.json(
        createApiError(
          ErrorCodes.VALIDATION_ERROR,
          'Invalid goal type. Must be GET_CLIENTS, APPLY_JOBS, RUN_SOCIAL, or CUSTOM_EXECUTION',
          { goalType },
          requestId,
          400
        ).toJSON(),
        { status: 400 }
      )
    }

    if (!input || typeof input !== 'object') {
      logger.warn('Invalid input', { ...context, requestId })
      return NextResponse.json(
        createApiError(
          ErrorCodes.VALIDATION_ERROR,
          'Input is required and must be an object',
          undefined,
          requestId,
          400
        ).toJSON(),
        { status: 400 }
      )
    }

    let result: { goalId: string; runId: string; success: boolean }
    try {
      result = await executeGoal(userId, goalType as GoalType, input)
    } catch (err: any) {
      if (err?.code === 'RUN_ALREADY_ACTIVE' && err.goalId && err.runId) {
        return NextResponse.json(
          { error: 'RUN_ALREADY_ACTIVE', goalId: err.goalId, runId: err.runId },
          { status: 409 }
        )
      }
      throw err
    }

    logger.info('Goal created successfully', { ...context, requestId, userId, goalId: result.goalId, runId: result.runId })

    if (!result.goalId) {
      throw new Error('Goal creation failed: No goal ID returned')
    }

    // Link intent_events to created goal/run when envelope was provided
    if (rawEnvelope && isIntentEnvelope(rawEnvelope)) {
      try {
        await supabase
          .from('intent_events')
          .update({ goal_id: result.goalId, run_id: result.runId ?? null })
          .eq('client_action_id', rawEnvelope.clientActionId)
          .eq('user_id', userId)
      } catch {
        // best-effort
      }
    }

    return NextResponse.json(result)
  } catch (error: any) {
    console.error(`[${requestId}] Error executing goal:`, error)
    
    // Capture error in Sentry
    const { captureException } = await import('@/lib/utils/sentry-integration')
    const supabase = await createClient()
    const { data: { user: authUser } } = await supabase.auth.getUser()
    
    // Try to get goalType from request body if available
    let goalTypeValue = 'unknown'
    try {
      const body = await request.json().catch(() => null)
      goalTypeValue = body?.goalType || 'unknown'
    } catch {
      // Body already consumed or not available
    }
    
    captureException(error, {
      userId: authUser?.id,
      requestId,
      goalType: goalTypeValue,
      action: 'execute_goal',
    })
    
    return NextResponse.json(
      { error: error.message || 'Failed to execute goal' },
      { status: 500 }
    )
  }
}
