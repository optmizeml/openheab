/**
 * Cron — Recompute reputation cache for active organizations.
 * Runs every 5 minutes, updates cache for orgs with recent activity.
 */

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { computeOperationalReputation, deriveOrgFingerprint } from '@/lib/reputation/compute'
import { getSystemProtocolMode } from '@/lib/guardian/mode'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const expectedSecret = process.env.CRON_SECRET
  if (!expectedSecret || authHeader !== `Bearer ${expectedSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { mode: guardianMode } = await getSystemProtocolMode()
  if (guardianMode === 'halted' || guardianMode === 'unsafe') {
    return NextResponse.json({ skipped: true, reason: 'guardian_' + guardianMode })
  }

  const supabase = createServiceClient()
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  // Get active organizations (have recent execution events or network edges)
  const { data: activeOrgs } = await supabase
    .from('execution_events')
    .select('organization_id')
    .gte('created_at', since7d)
    .limit(1000)

  const orgIds = new Set((activeOrgs ?? []).map((e: any) => e.organization_id))
  if (orgIds.size === 0) {
    return NextResponse.json({ updated: 0 })
  }

  let updated = 0
  for (const orgId of Array.from(orgIds).slice(0, 100)) {
    try {
      const reputation = await computeOperationalReputation(supabase, orgId)
      const orgFingerprint = deriveOrgFingerprint(orgId)
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()

      await supabase
        .from('org_reputation_cache')
        .upsert(
          {
            org_fingerprint: orgFingerprint,
            payload_json: reputation,
            expires_at: expiresAt,
            computed_at: new Date().toISOString(),
          },
          { onConflict: 'org_fingerprint' }
        )
      updated++
    } catch (e) {
      console.warn(`[Reputation Cache] Failed for org ${orgId}:`, e)
    }
  }

  return NextResponse.json({ updated })
}
