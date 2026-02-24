/**
 * SIDECAR — Device registration (internal, auth or pairing token)
 * Returns ephemeral signed device token for org + user + deviceId. TTL 10 min.
 * Pairing: supply pairing_token instead of session for initial pairing (rate limit 10/day/org).
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { createClient } from '@/lib/supabase/server'
import { signDeviceToken } from '@/lib/sidecar/device-token'
import { verifyPairingToken } from '@/lib/onboard/pairing-token'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

const REGISTRATIONS_PER_DAY_PER_ORG = 10

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const organizationId = (body.organizationId ?? body.orgId ?? request.nextUrl.searchParams.get('org')) as string
    const deviceId = (body.deviceId ?? body.device_id) as string
    const pairingToken = body.pairing_token ?? body.pairingToken
    const deviceLabel = typeof body.device_label === 'string' ? body.device_label.slice(0, 32) : undefined

    if (!deviceId) {
      return errorResponse('deviceId required', 400)
    }

    let userId: string
    let orgId: string

    if (pairingToken) {
      const payload = await verifyPairingToken(pairingToken, {
        usageRequired: 'sidecar_device_register',
        consume: true,
      })
      if (!payload) {
        return errorResponse('Invalid or expired pairing token', 400)
      }
      orgId = payload.organizationId
      userId = payload.userId
      if (organizationId && organizationId !== orgId) {
        return errorResponse('Organization mismatch', 400)
      }
    } else {
      if (!organizationId) {
        return errorResponse('organizationId and deviceId required (or pairing_token)', 400)
      }
      const membership = await requireOrgMembership(organizationId)
      userId = membership.userId
      orgId = organizationId
    }

    const supabase = await createClient()

    if (pairingToken) {
      const startOfDay = new Date()
      startOfDay.setUTCHours(0, 0, 0, 0)
      const { count } = await supabase
        .from('sidecar_device_registrations')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .gte('created_at', startOfDay.toISOString())
      if ((count ?? 0) >= REGISTRATIONS_PER_DAY_PER_ORG) {
        return errorResponse('Rate limit: max 10 device registrations per org per day', 429)
      }
    }

    await supabase
      .from('sidecar_device_registrations')
      .upsert(
        {
          organization_id: orgId,
          user_id: userId,
          device_id: deviceId,
          last_seen_at: new Date().toISOString(),
          revoked_at: null,
          ...(deviceLabel !== undefined && { device_label: deviceLabel || null }),
        },
        { onConflict: 'organization_id,device_id' }
      )

    const token = signDeviceToken({ orgId, userId, deviceId })

    // DNEL: Create first task after pairing (non-destructive, proactive intent)
    if (pairingToken) {
      try {
        const { createOperationalIntent } = await import('@/lib/intent/resolution-engine')
        const { recordFeedEvent } = await import('@/lib/execution/feed-writer')
        
        await createOperationalIntent(supabase, {
          organizationId: orgId,
          subjectType: 'onboarding',
          subjectFingerprint: 'first-device-' + deviceId.slice(0, 8),
          desiredState: 'ready',
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          createdVia: 'api',
          isProactive: true,
        })

        await recordFeedEvent(supabase, {
          organizationId: orgId,
          sourceType: 'runtime',
          humanSummary: 'System is ready to execute safe steps. Choose a subject to begin.',
          status: 'info',
        })
      } catch (e) {
        // Best-effort; don't fail pairing if intent creation fails
        console.warn('[DNEL] Failed to create first task:', e)
      }
    }

    return NextResponse.json({
      token,
      expiresInSeconds: 600,
      deviceId,
      orgId,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unauthorized'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return errorResponse(message, 400)
  }
}
