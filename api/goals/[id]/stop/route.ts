import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

/**
 * Stop Goal API
 * Pauses or cancels a running goal
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const goalId = params.id

    // Verify goal belongs to user
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .select('id, status')
      .eq('id', goalId)
      .eq('user_id', user.id)
      .single()

    if (goalError || !goal) {
      return NextResponse.json({ error: 'Goal not found' }, { status: 404 })
    }

    if (goal.status === 'completed' || goal.status === 'failed') {
      return NextResponse.json(
        { error: 'Cannot stop a completed or failed goal' },
        { status: 400 }
      )
    }

    // Update goal status
    const { error: updateError } = await supabase
      .from('goals')
      .update({
        status: 'paused',
        paused_at: new Date().toISOString(),
      })
      .eq('id', goalId)

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 500 }
      )
    }

    // Cancel any running execution runs
    await supabase
      .from('execution_runs')
      .update({
        status: 'canceled',
        ended_at: new Date().toISOString(),
      })
      .eq('goal_id', goalId)
      .eq('status', 'running')

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Error stopping goal:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to stop goal' },
      { status: 500 }
    )
  }
}
