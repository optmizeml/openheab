/**
 * MASS LAUNCH — Update autopilot settings (INTERNAL_UI).
 * POST body: { enabled, max_actions_per_hour, quiet_hours? }
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { recordFeedEvent } from '@/lib/execution/feed-writer'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)
    const supabase = await createClient()

    const body = await request.json().catch(() => ({}))
    const enabled = Boolean(body.enabled)
    const maxActionsPerHour = Math.max(1, Math.min(60, Number(body.max_actions_per_hour) || 10))
    const quietHours = body.quiet_hours as { enabled?: boolean; start?: string; end?: string } | null | undefined

    await supabase
      .from('autopilot_policies')
      .upsert(
        {
          org_id: organizationId,
          enabled,
          max_actions_per_hour: maxActionsPerHour,
          quiet_hours: quietHours ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'org_id' }
      )

    await recordFeedEvent(supabase, {
      organizationId,
      sourceType: 'runtime',
      humanSummary: enabled ? 'Autopilot enabled' : 'Autopilot disabled',
      status: 'info',
    }).catch(() => {})

    return NextResponse.json({ ok: true })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
