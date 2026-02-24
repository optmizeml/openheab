/**
 * Ambient Attention Engine — Cron. Every 2 min: run observers then reasoner per org.
 * Never executes; only creates intents. Suppressed when guardian degraded/unsafe.
 */

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { runConnectorObserver, runTemporalObserver } from '@/lib/attention/observers'
import { processAttentionQueue } from '@/lib/attention/reasoner'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()

  const { mode: guardianMode } = await getSystemProtocolMode()
  if (guardianMode === 'halted' || guardianMode === 'unsafe') {
    return NextResponse.json({ ok: true, skipped: 'guardian', processed: 0, intentsCreated: 0 })
  }

  const { data: connOrgs } = await supabase
    .from('org_connections')
    .select('organization_id')
    .not('organization_id', 'is', null)
  const { data: devOrgs } = await supabase
    .from('sidecar_device_registrations')
    .select('organization_id')
    .not('organization_id', 'is', null)
  const orgIds = [
    ...new Set([
      ...(connOrgs ?? []).map((r: { organization_id: string }) => r.organization_id),
      ...(devOrgs ?? []).map((r: { organization_id: string }) => r.organization_id),
    ]),
  ]
  if (orgIds.length === 0) {
    return NextResponse.json({ ok: true, processed: 0, intentsCreated: 0 })
  }

  await runConnectorObserver(supabase)
  await runTemporalObserver(supabase)

  let totalProcessed = 0
  let totalIntents = 0
  for (const orgId of orgIds) {
    const result = await processAttentionQueue(supabase, orgId)
    totalProcessed += result.processed
    totalIntents += result.intentsCreated
  }

  return NextResponse.json({
    ok: true,
    processed: totalProcessed,
    intentsCreated: totalIntents,
  })
}
