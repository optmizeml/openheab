export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Get next actions that will execute
 * Shows 1-3 upcoming actions with countdown
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const goalId = params.id
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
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

  if (goal.status !== 'running') {
    return NextResponse.json({ actions: [], countdown: null })
  }

  // Get latest run
  const { data: latestRun } = await supabase
    .from('execution_runs')
    .select('id, execution_plan, metadata')
    .eq('goal_id', goalId)
    .order('started_at', { ascending: false })
    .limit(1)
    .single()

  if (!latestRun || !latestRun.execution_plan) {
    return NextResponse.json({ actions: [], countdown: null })
  }

  const plan = latestRun.execution_plan as any[]
  if (!Array.isArray(plan)) {
    return NextResponse.json({ actions: [], countdown: null })
  }

  // Get recent events to determine which steps are completed
  const { data: recentEvents } = await supabase
    .from('execution_events')
    .select('kind, data_json')
    .eq('goal_id', goalId)
    .in('kind', ['plan_step_completed', 'plan_step_started', 'plan_step_paused'])
    .order('ts', { ascending: false })
    .limit(20)

  const completedStepIds = new Set<string>()
  const startedStepIds = new Set<string>()

  for (const event of recentEvents || []) {
    const stepId = event.data_json?.stepId
    if (stepId) {
      if (event.kind === 'plan_step_completed') {
        completedStepIds.add(stepId)
      } else if (event.kind === 'plan_step_started') {
        startedStepIds.add(stepId)
      }
    }
  }

  // Find next pending steps (not completed, not started)
  const nextSteps = plan
    .filter((step: any) => {
      const stepId = step.id || step.stepId
      return stepId && !completedStepIds.has(stepId) && !startedStepIds.has(stepId)
    })
    .slice(0, 3) // Get next 3
    .map((step: any) => ({
      stepId: step.id || step.stepId,
      title: step.title || step.description?.substring(0, 50) || 'Next step',
      description: step.description || '',
      capability: step.capability || step.requiredCapabilities?.[0] || 'unknown',
      executionMode: step.executionMode || 'execute',
      riskLevel: step.riskLevel || 'low',
      canCancel: step.executionMode !== 'ask_user' && step.riskLevel !== 'high',
    }))

  // Calculate countdown (if first step is about to execute)
  let countdown: number | null = null
  if (nextSteps.length > 0) {
    // Check if there's a scheduled execution time in metadata
    const metadata = latestRun.metadata as any
    if (metadata?.nextExecutionAt) {
      const nextExec = new Date(metadata.nextExecutionAt)
      const now = new Date()
      const diff = Math.max(0, Math.floor((nextExec.getTime() - now.getTime()) / 1000))
      if (diff > 0 && diff < 60) {
        countdown = diff
      }
    }
  }

  return NextResponse.json({
    actions: nextSteps,
    countdown,
  })
}
