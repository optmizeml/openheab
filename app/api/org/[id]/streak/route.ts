/**
 * V10 + V12.5 — Streak API
 * Returns current_streak_days, tasks_completed_this_week, drifts_prevented_this_week.
 * No PII. No org_id in response.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getStreakDataV12_5 } from '@/lib/v12_5/streak-engine'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: organizationId } = await params

    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .eq('organization_id', organizationId)
      .maybeSingle()

    if (!member) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const streak = await getStreakDataV12_5(organizationId)
    return NextResponse.json(streak)
  } catch (e) {
    console.error('[StreakAPI]', e)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
