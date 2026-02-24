export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateActionPreview } from '@/lib/executeos/action-preview'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Get action preview for a step
 * Phase 3: Shows what will happen before approval
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string; stepId: string } }
) {
  const goalId = params.id
  const stepId = params.stepId
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Get goal
  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .select('user_id, input_json, type')
    .eq('id', goalId)
    .single()

  if (goalError || !goal || goal.user_id !== user.id) {
    return NextResponse.json({ error: 'Goal not found or unauthorized' }, { status: 404 })
  }

  // Get execution run and plan
  const { data: run } = await supabase
    .from('execution_runs')
    .select('id, execution_plan')
    .eq('goal_id', goalId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (!run || !run.execution_plan) {
    return NextResponse.json({ error: 'Execution plan not found' }, { status: 404 })
  }

  // Find step in plan
  const steps = run.execution_plan as any[]
  const step = steps.find((s: any) => s.id === stepId)

  if (!step) {
    return NextResponse.json({ error: 'Step not found' }, { status: 404 })
  }

  // Generate preview
  try {
    const preview = await generateActionPreview(step, {
      goalId,
      runId: run.id,
      userId: user.id,
      input: goal.input_json,
    })

    return NextResponse.json(preview)
  } catch (error: any) {
    console.error('Error generating preview:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to generate preview' },
      { status: 500 }
    )
  }
}
