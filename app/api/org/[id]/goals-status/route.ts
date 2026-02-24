/**
 * ExecutionOS v3.4 — Goals status. goal_id, goal_type, state, stability_score, life_area_name.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { getGoalsStatusForOrg } from '@/lib/goals/goal-status'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)
    const service = createServiceClient()
    const list = await getGoalsStatusForOrg(service, organizationId)
    return NextResponse.json(list)
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Goals status unavailable'
    if (message.includes('Not authorized') || message.includes('Organization')) {
      return NextResponse.json({ error: message }, { status: 403 })
    }
    return NextResponse.json({ error: 'Goals status unavailable' }, { status: 500 })
  }
}
