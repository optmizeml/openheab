export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Resume a paused recurring goal
 * Phase 4: Allows users to resume recurring execution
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

  // Get goal
  const { data: goal } = await supabase
    .from('goals')
    .select('user_id, recurrence, paused_at, next_run_at')
    .eq('id', goalId)
    .single()

  if (!goal || goal.user_id !== user.id) {
    return NextResponse.json({ error: 'Goal not found or unauthorized' }, { status: 404 })
  }

  // Check if goal is recurring
  if (!goal.recurrence || goal.recurrence === 'once') {
    return NextResponse.json({ error: 'Goal is not recurring' }, { status: 400 })
  }

  // Check if not paused
  if (!goal.paused_at) {
    return NextResponse.json({ error: 'Goal is not paused' }, { status: 400 })
  }

  // Resume the goal (clear paused_at)
  const { error: updateError } = await supabase
    .from('goals')
    .update({ paused_at: null })
    .eq('id', goalId)

  if (updateError) {
    return NextResponse.json({ error: 'Failed to resume goal' }, { status: 500 })
  }

  // Get run ID for event
  const { data: run } = await supabase
    .from('execution_runs')
    .select('id')
    .eq('goal_id', goalId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (run) {
    await emitEvent(run.id, goalId, {
      kind: 'info',
      message: `Recurring goal resumed. Next run: ${goal.next_run_at ? new Date(goal.next_run_at).toLocaleString() : 'soon'}`,
      data: { action: 'resumed_recurring', next_run_at: goal.next_run_at },
    })
  }

  return NextResponse.json({ success: true, resumed: true })
}
