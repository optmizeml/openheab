/**
 * MASS LAUNCH — List execution guarantees for org (INTERNAL_UI)
 * GET /api/org/[id]/execution/guarantees?since=ISO8601
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { computeFinishGuarantee, listIntentGuarantees } from '@/lib/execution/guarantee'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)
    const supabase = await createClient()
    const since = request.nextUrl.searchParams.get('since') ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

    const { data: connections } = await supabase
      .from('org_connections')
      .select('id')
      .eq('organization_id', organizationId)
    const connectionIds = (connections || []).map((c: { id: string }) => c.id)

    const eventIds = new Set<string>()

    if (connectionIds.length > 0) {
      const { data: queueRows } = await supabase
        .from('connector_execution_queue')
        .select('execution_event_id')
        .in('connection_id', connectionIds)
        .gte('created_at', since)
        .not('execution_event_id', 'is', null)
      for (const r of queueRows || []) {
        const eid = (r as { execution_event_id: string | null }).execution_event_id
        if (eid) eventIds.add(eid)
      }
    }

    const { data: planRows } = await supabase
      .from('sidecar_plan_requests')
      .select('execution_event_id')
      .eq('organization_id', organizationId)
      .gte('created_at', since)
      .not('execution_event_id', 'is', null)
    for (const r of planRows || []) {
      const eid = (r as { execution_event_id: string | null }).execution_event_id
      if (eid) eventIds.add(eid)
    }

    const guarantees: Awaited<ReturnType<typeof computeFinishGuarantee>>[] = []
    for (const eid of Array.from(eventIds).slice(0, 100)) {
      const g = await computeFinishGuarantee(supabase, organizationId, eid)
      if (g) guarantees.push(g)
    }

    const intentGuarantees = await listIntentGuarantees(supabase, organizationId, 50)
    for (const ig of intentGuarantees) guarantees.push(ig)

    return NextResponse.json({ guarantees })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
