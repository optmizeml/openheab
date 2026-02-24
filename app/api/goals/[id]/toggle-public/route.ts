export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Toggle public sharing for a goal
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

  const body = await req.json()
  const { public: isPublic } = body

  // Get goal to verify ownership
  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .select('user_id')
    .eq('id', goalId)
    .single()

  if (goalError || !goal || goal.user_id !== user.id) {
    return NextResponse.json({ error: 'Goal not found or unauthorized' }, { status: 404 })
  }

  // Update public flag
  const { error: updateError } = await supabase
    .from('goals')
    .update({ public: isPublic })
    .eq('id', goalId)

  if (updateError) {
    return NextResponse.json({ error: 'Failed to update sharing settings' }, { status: 500 })
  }

  return NextResponse.json({ success: true, public: isPublic })
}
