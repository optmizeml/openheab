/**
 * V14 — List assist devices for org (no secrets)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orgId } = await params
    await requireOrgMembership(orgId)
    const supabase = createServiceClient()

    const { data: rows } = await supabase
      .from('assist_devices')
      .select('device_id, platform, last_seen_at, is_disabled, allow_actions, created_at')
      .eq('org_id', orgId)
      .order('last_seen_at', { ascending: false, nullsFirst: false })

    const devices = (rows ?? []).map((r: Record<string, unknown>) => ({
      device_id: r.device_id,
      platform: r.platform ?? 'unknown',
      last_seen_at: r.last_seen_at ?? null,
      is_disabled: r.is_disabled ?? false,
      allow_actions: r.allow_actions ?? false,
      created_at: r.created_at ?? null,
    }))
    const out = sanitizeResponse({ devices } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out)
  } catch {
    const out = sanitizeResponse({ error: 'Unavailable.', error_code: 'SERVER_ERROR' } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 500 })
  }
}
