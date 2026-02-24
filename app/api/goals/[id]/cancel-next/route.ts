export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Cancel next scheduled action
 * Allows user to prevent next action from executing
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

  const body = await req.json()
  const { stepId } = body

  if (!stepId) {
    return NextResponse.json({ error: 'stepId required' }, { status: 400 })
  }

  // Get goal to verify ownership
  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .select('user_id, status')
    .eq('id', goalId)
    .single()

  if (goalError || !goal || goal.user_id !== user.id) {
    return NextResponse.json({ error: 'Goal not found' }, { status: 404 })
  }

  // Get latest run
  const { data: latestRun } = await supabase
    .from('execution_runs')
    .select('id, metadata')
    .eq('goal_id', goalId)
    .order('started_at', { ascending: false })
    .limit(1)
    .single()

  if (!latestRun) {
    return NextResponse.json({ error: 'Run not found' }, { status: 404 })
  }

  // Emit cancellation event
  await emitEvent(latestRun.id, goalId, {
    kind: 'info',
    message: `Next action canceled by user`,
    data: {
      stepId,
      action: 'cancel_next',
      canceledAt: new Date().toISOString(),
    },
  })

  // Update run metadata to mark step as canceled
  const metadata = (latestRun.metadata as any) || {}
  const canceledSteps = metadata.canceledSteps || []
  if (!canceledSteps.includes(stepId)) {
    canceledSteps.push(stepId)
  }

  await supabase
    .from('execution_runs')
    .update({
      metadata: {
        ...metadata,
        canceledSteps,
      },
    })
    .eq('id', latestRun.id)

  return NextResponse.json({ success: true, message: 'Action canceled' })
}
