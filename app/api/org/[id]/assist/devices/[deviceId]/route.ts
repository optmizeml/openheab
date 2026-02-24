/**
 * V14 — Update assist device (e.g. allow_actions toggle)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; deviceId: string }> }
) {
  try {
    const { id: orgId, deviceId } = await params
    await requireOrgMembership(orgId)
    const body = await request.json().catch(() => ({}))
    const allowActions = typeof (body as { allow_actions?: boolean }).allow_actions === 'boolean'
      ? (body as { allow_actions: boolean }).allow_actions
      : undefined

    const supabase = createServiceClient()
    const { data: device } = await supabase
      .from('assist_devices')
      .select('id')
      .eq('org_id', orgId)
      .eq('device_id', deviceId)
      .maybeSingle()

    if (!device) {
      return NextResponse.json(
        sanitizeResponse({ error: 'Device not found.', error_code: 'NOT_FOUND' } as Record<string, unknown>),
        { status: 404 }
      )
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (allowActions !== undefined) updates.allow_actions = allowActions

    await supabase
      .from('assist_devices')
      .update(updates)
      .eq('device_id', deviceId)
      .eq('org_id', orgId)

    const out = sanitizeResponse({ ok: true } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out)
  } catch {
    const out = sanitizeResponse({ error: 'Unavailable.', error_code: 'SERVER_ERROR' } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 500 })
  }
}
