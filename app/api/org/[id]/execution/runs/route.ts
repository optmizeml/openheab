/**
 * Phase 43 — Execution proof trail. List runs (and steps) for org (INTERNAL_UI).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { respondError } from '@/lib/protocol/respond'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const { id: organizationId } = await params

    const { data: orgMember } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    if (!orgMember) {
      return respondError('Organization not found or access denied', 403)
    }

    const { searchParams } = new URL(request.url)
    const since = searchParams.get('since')

    let query = supabase
      .from('execution_runs')
      .select('id, execution_event_id, plane, status, started_at, finished_at, last_error_code, idempotency_key')
      .eq('org_id', organizationId)
      .order('started_at', { ascending: false })
      .limit(100)

    if (since) {
      query = query.gte('started_at', since)
    }

    const { data: runs, error: runsError } = await query

    if (runsError) {
      return NextResponse.json({ error: runsError.message }, { status: 500 })
    }

    const runIds = (runs ?? []).map((r: { id: string }) => r.id)
    const stepsByRun: Record<string, unknown[]> = {}
    if (runIds.length > 0) {
      const { data: steps } = await supabase
        .from('execution_run_steps')
        .select('run_id, step_index, action_key, provider, result_status, safe_detail_json')
        .in('run_id', runIds)
        .order('step_index')
      for (const s of steps ?? []) {
        const rid = (s as { run_id: string }).run_id
        if (!stepsByRun[rid]) stepsByRun[rid] = []
        stepsByRun[rid].push(s)
      }
    }

    const runsWithSteps = (runs ?? []).map((r: { id: string } & Record<string, unknown>) => ({
      ...r,
      steps: stepsByRun[r.id] ?? [],
    }))

    return NextResponse.json({ runs: runsWithSteps })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
