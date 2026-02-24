/**
 * PUBLIC SOLO PAIRING — Auto-create organization invisibly for solo users
 * Solo users can pair without explicitly creating an organization.
 * Organization is auto-created and invisible to the user.
 * 
 * MASTER DIRECTIVE: Solo users are the primary propagation vector.
 * This endpoint makes organization creation invisible.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createPairingToken } from '@/lib/onboard/pairing-token'
import { createServiceClient } from '@/lib/supabase/service'
import { errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { requireAuth } from '@/lib/api-utils/auth'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

/**
 * POST /api/public/pair
 * Solo user pairing: Auto-creates organization invisibly, returns pairing token
 * Body: { deviceId, deviceLabel? }
 * Returns: { pairingToken, expiresAt, expiresInSeconds, organizationId }
 * 
 * For authenticated users: Auto-creates "Personal" organization if none exists
 * Organization creation is invisible - user never sees it
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const deviceId = body.deviceId || body.device_id
    const deviceLabel = typeof body.device_label === 'string' ? body.device_label.slice(0, 32) : undefined

    if (!deviceId) {
      return errorResponse('deviceId required', 400)
    }

    // Require authentication (solo users still need auth for safety/accountability)
    const auth = await requireAuth(request)
    if (auth instanceof NextResponse) {
      return auth
    }
    const userId = auth.userId

    const supabase = createServiceClient()

    // Get or create default organization (invisible to user)
    let orgId: string

    // Check if user has any organizations
    const { data: existingOrgs } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', userId)
      .limit(1)

    if (existingOrgs && existingOrgs.length > 0) {
      orgId = existingOrgs[0].organization_id
    } else {
      // MASTER DIRECTIVE: Auto-create minimal organization invisibly
      // User never thinks "I'm creating an organization" - they're just pairing
      const { data: newOrg, error: orgError } = await supabase
        .from('organizations')
        .insert({
          name: 'Personal',
          owner_user_id: userId,
        })
        .select()
        .single()

      if (orgError || !newOrg) {
        return errorResponse('Failed to create organization', 500)
      }

      orgId = newOrg.id

      // Add user as owner member
      await supabase
        .from('organization_members')
        .insert({
          organization_id: orgId,
          user_id: userId,
          role: 'owner',
        })
    }

    // Create pairing token
    const { token: pairingToken, expiresAt, expiresInSeconds } = await createPairingToken({
      organizationId: orgId,
      userId,
    })

    return NextResponse.json({
      pairingToken,
      expiresAt,
      expiresInSeconds,
      organizationId: orgId,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Pairing failed'
    return errorResponse(message, 400)
  }
}
