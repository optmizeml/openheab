import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { executeGoal, type GoalType } from '@/lib/executeos/engine'

/**
 * Execute Goal API
 * Single entry point for all goal execution
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { goalType, input } = await request.json()

    if (!goalType || !['GET_CLIENTS', 'APPLY_JOBS', 'RUN_SOCIAL'].includes(goalType)) {
      return NextResponse.json(
        { error: 'Invalid goal type. Must be GET_CLIENTS, APPLY_JOBS, or RUN_SOCIAL' },
        { status: 400 }
      )
    }

    if (!input || typeof input !== 'object') {
      return NextResponse.json(
        { error: 'Input is required and must be an object' },
        { status: 400 }
      )
    }

    // Check plan limits (if subscriptions exist)
    // TODO: Implement plan-based rate limiting

    // Execute goal
    const result = await executeGoal(user.id, goalType as GoalType, input)

    return NextResponse.json(result)
  } catch (error: any) {
    console.error('Error executing goal:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to execute goal' },
      { status: 500 }
    )
  }
}
