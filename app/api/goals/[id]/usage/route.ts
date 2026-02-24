export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserPlan, getDailyExecutionCount } from '@/lib/executeos/plans'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Get usage stats for a goal (emails sent, executions, caps)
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
    .select('user_id')
    .eq('id', goalId)
    .single()

  if (goalError || !goal || goal.user_id !== user.id) {
    return NextResponse.json({ error: 'Goal not found or unauthorized' }, { status: 404 })
  }

  // Get user plan and usage
  const plan = await getUserPlan(user.id)
  const usage = await getDailyExecutionCount(user.id)

  return NextResponse.json({
    emailCount: usage.emailCount,
    emailCap: plan.dailyEmailCap,
    execCount: usage.execCount,
    execCap: plan.dailyExecCap,
    planTier: plan.planTier,
  })
}
