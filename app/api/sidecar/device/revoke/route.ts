/**
 * SIDECAR — Revoke device (auth required)
 * POST /api/sidecar/device/revoke
 * Sets revoked_at so verifyDeviceToken / plan / report / stream reject the device.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS: RouteClassification = 'INTERNAL_CONTROL'
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const organizationId = (body.organizationId ?? body.orgId ?? request.nextUrl.searchParams.get('org')) as string
    const deviceId = (body.deviceId ?? body.device_id) as string

    if (!organizationId || !deviceId) {
      return errorResponse('organizationId and deviceId required', 400)
    }

    await requireOrgMembership(organizationId)
    const supabase = await createClient()

    const { error } = await supabase
      .from('sidecar_device_registrations')
      .update({
        revoked_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
      })
      .eq('organization_id', organizationId)
      .eq('device_id', deviceId)

    if (error) {
      return errorResponse(error.message, 500)
    }

    return NextResponse.json({ ok: true, deviceId, revoked: true })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unauthorized'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return errorResponse(message, 400)
  }
}
