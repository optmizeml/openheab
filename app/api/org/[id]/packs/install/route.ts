/**
 * V13.7 — Pack install. INTERNAL_UI. Fail closed. No execution.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { installPackForOrg } from '@/lib/v13_7/pack-install'
import { validatePackCode, getPackByCode } from '@/lib/v13_7/pack-engine'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    const { userId } = await requireOrgMembership(organizationId)
    const supabase = await createClient()
    const service = createServiceClient()

    const body = (await request.json().catch(() => ({}))) as { pack_code?: string; by?: string }
    const packCode = typeof body.pack_code === 'string' ? body.pack_code.trim() : ''
    if (!validatePackCode(packCode)) {
      return NextResponse.json({ error: 'Invalid pack code' }, { status: 400 })
    }

    const pack = await getPackByCode(service, packCode)
    if (!pack) {
      return NextResponse.json({ error: 'Pack not found' }, { status: 404 })
    }

    await recordGrowthEvent(service, organizationId, 'pack_install_started').catch(() => {})

    const result = await installPackForOrg(supabase, organizationId, packCode, {
      by: typeof body.by === 'string' ? body.by : null,
    })

    if (result.status === 'invalid_code' || result.status === 'not_found') {
      await recordGrowthEvent(service, organizationId, 'pack_install_failed').catch(() => {})
      return NextResponse.json({ error: 'Pack not found' }, { status: 404 })
    }

    if (result.status === 'connect_required') {
      await recordGrowthEvent(service, organizationId, 'pack_install_connect_required').catch(() => {})
      const out = { status: 'connect_required' as const, approval_id: result.approval_id, cta_url: result.cta_url }
      assertNoLeak(out)
      return NextResponse.json(sanitizeResponse(out))
    }

    if (result.status === 'needs_choice') {
      await recordGrowthEvent(service, organizationId, 'pack_install_needs_choice').catch(() => {})
      const out = { status: 'needs_choice' as const, approval_id: result.approval_id }
      assertNoLeak(out)
      return NextResponse.json(sanitizeResponse(out))
    }

    if (result.status === 'awaiting_approval') {
      await recordGrowthEvent(service, organizationId, 'pack_install_succeeded').catch(() => {})
      const out = {
        status: 'awaiting_approval' as const,
        approval_id: result.approval_id,
        routine_ids_count: result.routine_ids_count,
      }
      assertNoLeak(out)
      return NextResponse.json(sanitizeResponse(out))
    }

    return NextResponse.json({ error: 'Install failed' }, { status: 500 })
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
