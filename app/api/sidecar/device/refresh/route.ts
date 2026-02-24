/**
 * SIDECAR — Device token refresh (auth required)
 * POST /api/sidecar/device/refresh
 * Issues new device token and invalidates previous (sets last_token_issued_at).
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { createClient } from '@/lib/supabase/server'
import { signDeviceToken } from '@/lib/sidecar/device-token'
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

    const { userId } = await requireOrgMembership(organizationId)
    const supabase = await createClient()

    const now = new Date().toISOString()

    await supabase
      .from('sidecar_device_registrations')
      .upsert(
        {
          organization_id: organizationId,
          user_id: userId,
          device_id: deviceId,
          last_seen_at: now,
          last_token_issued_at: now,
        },
        { onConflict: 'organization_id,device_id' }
      )

    const token = signDeviceToken({ orgId: organizationId, userId, deviceId })

    return NextResponse.json({
      token,
      expiresInSeconds: 600,
      deviceId,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unauthorized'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return errorResponse(message, 400)
  }
}
