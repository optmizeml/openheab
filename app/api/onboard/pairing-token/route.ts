/**
 * MASS LAUNCH — Create pairing token for onboarding (INTERNAL_UI)
 * POST /api/onboard/pairing-token
 * Returns short-lived token scoped to org; allowed usage: sidecar_device_register, runtime_set_token.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { createPairingToken } from '@/lib/onboard/pairing-token'
import { errorResponse } from '@/lib/execution-connectors/auth-helpers'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const organizationId = (body.organizationId ?? body.orgId) as string
    if (!organizationId) {
      return errorResponse('organizationId required', 400)
    }
    const { userId } = await requireOrgMembership(organizationId)
    const { token, expiresAt, expiresInSeconds } = await createPairingToken({
      organizationId,
      userId,
    })
    return NextResponse.json({
      token,
      expiresAt,
      expiresInSeconds,
      allowedUsage: ['sidecar_device_register', 'runtime_set_token'],
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Bad request'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return errorResponse(message, 400)
  }
}
