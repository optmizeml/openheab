/**
 * One cron tick: global orchestrator. Auth: CRON_SECRET Bearer.
 * Uses createServiceClient() only; no cookie-based auth. Returns counts only (no org identifiers).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { runGlobalOrchestratorTick } from '@/lib/runtime/orchestrator'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const service = createServiceClient()
  const result = await runGlobalOrchestratorTick(service)

  const raw = {
    ok: result.ok,
    orgs_checked: result.evaluatedOrgs,
    jobs_enqueued: result.enqueuedRoutines + result.enqueuedMaintenance,
    at: new Date().toISOString(),
  }
  const summary = sanitizeResponse(raw) as typeof raw
  assertNoLeak(summary)
  return NextResponse.json(summary)
}
