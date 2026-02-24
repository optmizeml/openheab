export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Get execution health metrics
 * Success rate, tasks completed/blocked, average completion time
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    // Get all goals for user
    const { data: goals } = await supabase
      .from('goals')
      .select('id, status, created_at, completed_at')
      .eq('user_id', user.id)

    if (!goals || goals.length === 0) {
      return NextResponse.json({
        successRate: 100,
        tasksCompleted: 0,
        tasksBlocked: 0,
        averageCompletionTime: 0,
        totalGoals: 0,
        activeGoals: 0,
      })
    }

    // Calculate metrics
    const completed = goals.filter(g => g.status === 'completed').length
    const failed = goals.filter(g => g.status === 'failed').length
    const active = goals.filter(g => g.status === 'running' || g.status === 'pending').length
    const total = goals.length

    // Success rate (completed / (completed + failed))
    const successRate = completed + failed > 0
      ? (completed / (completed + failed)) * 100
      : 100

    // Get execution events to count tasks
    const { data: events } = await supabase
      .from('execution_events')
      .select('kind, goal_id')
      .in('goal_id', goals.map(g => g.id))
      .in('kind', ['plan_step_completed', 'execution_paused', 'integration_required'])

    const tasksCompleted = events?.filter(e => e.kind === 'plan_step_completed').length || 0
    const tasksBlocked = events?.filter(e => 
      e.kind === 'execution_paused' || e.kind === 'integration_required'
    ).length || 0

    // Calculate average completion time
    const completedGoals = goals.filter(g => g.status === 'completed' && g.completed_at && g.created_at)
    let averageCompletionTime = 0

    if (completedGoals.length > 0) {
      const totalTime = completedGoals.reduce((sum, goal) => {
        const start = new Date(goal.created_at).getTime()
        const end = new Date(goal.completed_at).getTime()
        return sum + (end - start)
      }, 0)
      averageCompletionTime = (totalTime / completedGoals.length) / (1000 * 60) // Convert to minutes
    }

    const actionRequired = tasksBlocked > 0 || (completed + failed > 0 && successRate < 80)
    return NextResponse.json({
      summary: actionRequired ? 'Action required.' : 'No action required.',
      successRate: Math.round(successRate),
      tasksCompleted,
      tasksBlocked,
      averageCompletionTime: Math.round(averageCompletionTime),
      totalGoals: total,
      activeGoals: active,
    })
  } catch (error: any) {
    console.error('Error fetching execution health:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
