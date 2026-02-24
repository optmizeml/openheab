export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Deny a step (skip execution)
 * Phase 3: User can deny steps that require approval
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

  const { stepId } = await req.json()

  if (!stepId) {
    return NextResponse.json({ error: 'stepId is required' }, { status: 400 })
  }

  // Get goal
  const { data: goal } = await supabase
    .from('goals')
    .select('user_id')
    .eq('id', goalId)
    .single()

  if (!goal || goal.user_id !== user.id) {
    return NextResponse.json({ error: 'Goal not found or unauthorized' }, { status: 404 })
  }

  // Get execution run
  const { data: run } = await supabase
    .from('execution_runs')
    .select('id, metadata')
    .eq('goal_id', goalId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (!run) {
    return NextResponse.json({ error: 'Execution run not found' }, { status: 404 })
  }

  // Emit denial event
  await emitEvent(run.id, goalId, {
    kind: 'info',
    message: `Step ${stepId} denied by user`,
    data: {
      stepId,
      action: 'denied',
    },
  })

  // Store denial in metadata
  await supabase
    .from('execution_runs')
    .update({
      metadata: {
        ...(run.metadata || {}),
        deniedSteps: [...((run.metadata as any)?.deniedSteps || []), stepId],
      },
    })
    .eq('id', run.id)

  return NextResponse.json({ success: true, stepId })
}
