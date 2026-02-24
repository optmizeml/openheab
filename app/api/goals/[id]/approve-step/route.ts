export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Approve a step for execution
 * Phase 3: Enhanced with edited details support
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const goalId = params.id
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { stepId, editedDetails } = await req.json()

  if (!stepId) {
    return NextResponse.json({ error: 'stepId is required' }, { status: 400 })
  }

  // Get goal
  const { data: goal } = await supabase
    .from('goals')
    .select('user_id, status')
    .eq('id', goalId)
    .single()

  if (!goal || goal.user_id !== user.id) {
    return NextResponse.json({ error: 'Goal not found or unauthorized' }, { status: 404 })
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
    return NextResponse.json({ error: 'Execution run not found' }, { status: 404 })
  }

  // Track resumed runs for telemetry
  const { incrementResumedRunsCount } = await import('@/lib/executeos/beta-telemetry')
  await incrementResumedRunsCount(user.id, goalId, run.id)

  // Emit approval event (this will trigger "Approved. Continuing." message in chat)
  await emitEvent(run.id, goalId, {
    kind: 'execution_resumed',
    message: `Step ${stepId} approved for execution`,
    data: {
      stepId,
      editedDetails: editedDetails || null,
      approved: true,
    },
  }, user.id)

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

  // Store approval in metadata
  await supabase
    .from('execution_runs')
    .update({
      metadata: {
        ...(run.metadata || {}),
        approvedSteps: [...((run.metadata as any)?.approvedSteps || []), stepId],
        stepEdits: editedDetails ? {
          ...((run.metadata as any)?.stepEdits || {}),
          [stepId]: editedDetails,
        } : (run.metadata as any)?.stepEdits || {},
      },
    })
    .eq('id', run.id)

  return NextResponse.json({ success: true, stepId })
}
