export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resumeGoalWithNewRun } from '@/lib/executeos/engine'
import { logger, generateRequestId, getRequestContext } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import { isIntentEnvelope } from '@/lib/executeos/intent-envelope'
import { persistIntentEnvelope } from '@/lib/executeos/persist-intent'
import { logRunObservability } from '@/lib/executeos/observability-run'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Resume a paused goal execution. Requires IntentEnvelope (source = resume_button).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const requestId = generateRequestId()
  const context = getRequestContext(request)
  const goalId = params.id

  try {
    const { requireAuth } = await import('@/lib/api-utils/auth')
    const auth = await requireAuth(request)
    if (auth instanceof NextResponse) return auth
    const userId = auth.userId

    const supabase = await createClient()

    let body: { intentEnvelope?: unknown }
    try {
      body = await request.json()
    } catch {
      body = {}
    }
    const intentEnvelope = body.intentEnvelope
    if (!intentEnvelope || !isIntentEnvelope(intentEnvelope)) {
      return NextResponse.json(
        createApiError(ErrorCodes.VALIDATION_ERROR, 'Resume requires intentEnvelope', { code: 'MISSING_ENVELOPE' }, requestId, 400).toJSON(),
        { status: 400 }
      )
    }
    if (intentEnvelope.source !== 'resume_button') {
      return NextResponse.json(
        createApiError(ErrorCodes.VALIDATION_ERROR, 'Resume envelope must have source resume_button', { code: 'INVALID_SOURCE' }, requestId, 400).toJSON(),
        { status: 400 }
      )
    }
    const envelopeGoalId = intentEnvelope.goalId ?? intentEnvelope.threadId
    if (envelopeGoalId && envelopeGoalId !== goalId) {
      return NextResponse.json(
        createApiError(ErrorCodes.VALIDATION_ERROR, 'NOT_RESUMABLE: goalId mismatch', { code: 'NOT_RESUMABLE' }, requestId, 409).toJSON(),
        { status: 409 }
      )
    }

    // Get goal to verify ownership
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .select('*')
      .eq('id', goalId)
      .eq('user_id', userId)
      .single()

    if (goalError || !goal) {
      logger.warn('Goal not found for resume', { ...context, requestId, goalId, error: goalError })
      return NextResponse.json(
        createApiError(ErrorCodes.NOT_FOUND, 'Goal not found', undefined, requestId, 404).toJSON(),
        { status: 404 }
      )
    }

    if (goal.status !== 'paused') {
      return NextResponse.json(
        createApiError(ErrorCodes.VALIDATION_ERROR, 'NOT_RESUMABLE: goal is not paused', { code: 'NOT_RESUMABLE' }, requestId, 409).toJSON(),
        { status: 409 }
      )
    }

    const { data: oldRun } = await supabase
      .from('execution_runs')
      .select('id, status, metadata')
      .eq('goal_id', goalId)
      .order('started_at', { ascending: false })
      .limit(1)
      .single()
    const resumable = oldRun?.status === 'paused'
    if (!oldRun || !resumable) {
      return NextResponse.json(
        createApiError(ErrorCodes.VALIDATION_ERROR, 'NOT_RESUMABLE: run is not paused', { code: 'NOT_RESUMABLE' }, requestId, 409).toJSON(),
        { status: 409 }
      )
    }

    // Mark old run terminal = NEEDS_YOU (historical record; no more events)
    const oldMeta = (oldRun as { metadata?: Record<string, unknown> }).metadata || {}
    await supabase
      .from('execution_runs')
      .update({
        status: 'completed',
        ended_at: new Date().toISOString(),
        metadata: { ...oldMeta, terminal: 'NEEDS_YOU' },
      })
      .eq('id', oldRun.id)
    logRunObservability('TERMINAL_SET', {
      goalId,
      runId: oldRun.id,
      timestamp: new Date().toISOString(),
      terminal: 'NEEDS_YOU',
    })

    // Create NEW run linked to same goal
    const { data: newRun, error: newRunError } = await supabase
      .from('execution_runs')
      .insert({ goal_id: goalId, status: 'running' })
      .select('id')
      .single()
    if (newRunError || !newRun) {
      logger.error('Failed to create new run on resume', { ...context, requestId, goalId, error: newRunError })
      return NextResponse.json(
        createApiError(ErrorCodes.INTERNAL_ERROR, 'Failed to create new run', undefined, requestId, 500).toJSON(),
        { status: 500 }
      )
    }
    const newRunId = (newRun as { id: string }).id

    try {
      await persistIntentEnvelope(supabase, userId, intentEnvelope, { goalId, runId: newRunId })
    } catch (e) {
      logger.warn('Intent persist failed on resume', { ...context, requestId })
    }

    await supabase
      .from('goals')
      .update({ status: 'running' })
      .eq('id', goalId)

    resumeGoalWithNewRun(goalId, newRunId, userId)

    return NextResponse.json({ goalId, runId: newRunId })
  } catch (error: any) {
    console.error('Error resuming goal:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to resume goal' },
      { status: 500 }
    )
  }
}
