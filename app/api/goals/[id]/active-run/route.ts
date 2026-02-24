/**
 * GET /api/goals/[id]/active-run
 * Returns the current active (running, non-terminal) run for the goal so the client can reconnect
 * after reload. Used for page reconnect: restore UI and reconnect execution stream.
 */

export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const goalId = params.id
  if (!goalId) {
    return NextResponse.json({ error: 'Goal id required' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .select('id')
    .eq('id', goalId)
    .eq('user_id', user.id)
    .single()

  if (goalError || !goal) {
    return NextResponse.json({ error: 'Goal not found' }, { status: 404 })
  }

  const { data: runs } = await supabase
    .from('execution_runs')
    .select('id, status, metadata')
    .eq('goal_id', goalId)
    .eq('status', 'running')
    .order('started_at', { ascending: false })
    .limit(5)

  const active = (runs || []).find(
    (r: { metadata?: { terminal?: string } }) => !(r.metadata && r.metadata.terminal)
  )
  if (!active) {
    return NextResponse.json({ runId: null, status: null }, { status: 200 })
  }

  return NextResponse.json({
    runId: (active as { id: string }).id,
    status: (active as { status: string }).status,
  })
}
