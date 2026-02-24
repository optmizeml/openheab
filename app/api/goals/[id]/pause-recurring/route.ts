export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Pause a recurring goal
 * Phase 4: Allows users to temporarily stop recurring execution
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
    .select('user_id, recurrence, paused_at')
    .eq('id', goalId)
    .single()

  if (!goal || goal.user_id !== user.id) {
    return NextResponse.json({ error: 'Goal not found or unauthorized' }, { status: 404 })
  }

  // Check if goal is recurring
  if (!goal.recurrence || goal.recurrence === 'once') {
    return NextResponse.json({ error: 'Goal is not recurring' }, { status: 400 })
  }

  // Check if already paused
  if (goal.paused_at) {
    return NextResponse.json({ error: 'Goal is already paused' }, { status: 400 })
  }

  // Pause the goal
  const { error: updateError } = await supabase
    .from('goals')
    .update({ paused_at: new Date().toISOString() })
    .eq('id', goalId)

  if (updateError) {
    return NextResponse.json({ error: 'Failed to pause goal' }, { status: 500 })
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
      message: `Recurring goal paused. Next run will be skipped until resumed.`,
      data: { action: 'paused_recurring' },
    })
  }

  return NextResponse.json({ success: true, paused: true })
}
