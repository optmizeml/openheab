/**
 * Apply Policy Preset
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { createServiceClient } from '@/lib/supabase/service'
import { applyPolicyPreset, type PolicyPreset } from '@/lib/execution/policy-packs'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const satisfies RouteClassification

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orgId } = await params
    await requireOrgMembership(orgId)

    const body = await request.json()
    const { preset, connectionId, deviceId } = body as {
      preset: PolicyPreset
      connectionId?: string
      deviceId?: string
    }

    if (!preset) {
      return NextResponse.json({ error: 'preset required' }, { status: 400 })
    }

    const supabase = createServiceClient()
    const result = await applyPolicyPreset(supabase, orgId, preset, connectionId, deviceId)

    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to apply preset' }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Failed to apply policy preset'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
