/**
 * PUBLIC PAIR CLAIM — Claim pairing session and register device
 * Validates session cookie, generates device token, creates org if needed
 * v1.1: Idempotent, rate-limited, with proper error codes
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { signDeviceToken } from '@/lib/sidecar/device-token'
import { errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { checkClaimRateLimit, getClientIP } from '@/lib/pairing/rate-limit'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

/**
 * POST /api/public/pair/claim
 * Claims a pairing session and registers device
 * Body: { session_id, device_id, device_label? }
 * 
 * Idempotent: If same device_id claims same session → returns same result
 * Conflict: If different device_id claims claimed session → 409
 * Expired: If session expired → 410
 * Rate limited: If too many claims → 429
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const sessionId = body.session_id
    const deviceId = body.device_id || body.deviceId
    const deviceLabel = typeof body.device_label === 'string' ? body.device_label.slice(0, 32) : undefined

    if (!sessionId || !deviceId) {
      return NextResponse.json(
        { error: 'session_id and device_id required', error_code: 'VALIDATION_ERROR' },
        { status: 400 }
      )
    }

    // Get session cookie
    const sessionCookie = request.cookies.get('executionos_pair_session')?.value

    if (!sessionCookie || sessionCookie !== sessionId) {
      return NextResponse.json(
        { error: 'Invalid or missing session cookie', error_code: 'INVALID_SESSION_COOKIE' },
        { status: 401 }
      )
    }

    const serviceSupabase = createServiceClient()

    // Validate session and check status
    const { data: session, error: sessionError } = await serviceSupabase
      .from('pairing_sessions')
      .select('*')
      .eq('session_id', sessionId)
      .single()

    if (sessionError || !session) {
      return NextResponse.json(
        { error: 'Session not found', error_code: 'SESSION_NOT_FOUND' },
        { status: 404 }
      )
    }

    // Check expiration (auto-expire)
    if (new Date(session.expires_at) < new Date()) {
      // Auto-mark as expired
      await serviceSupabase
        .from('pairing_sessions')
        .update({ status: 'expired' })
        .eq('session_id', sessionId)

      return NextResponse.json(
        { error: 'Session expired', error_code: 'SESSION_EXPIRED' },
        { status: 410 }
      )
    }

    // Idempotency: If already claimed by same device, return success
    if (session.status === 'claimed' && session.claimed_device_id === deviceId) {
      // Metrics tracked via pairing_sessions table aggregation
      const sessionUserId = (session as { user_id?: string }).user_id
      // Get organization from session or device registration
      let orgIdForToken: string | null = (session as any).organization_id || null

      if (!orgIdForToken && sessionUserId) {
        // Fallback: find org from device registration
        const { data: registration } = await serviceSupabase
          .from('sidecar_device_registrations')
          .select('organization_id, user_id')
          .eq('device_id', deviceId)
          .eq('user_id', sessionUserId)
          .single()

        if (registration) {
          orgIdForToken = registration.organization_id
        }
      }

      if (orgIdForToken && sessionUserId) {
        // Re-generate token (or could store it, but regenerating is safer)
        const deviceToken = signDeviceToken({
          orgId: orgIdForToken,
          userId: sessionUserId,
          deviceId,
        })

        return NextResponse.json({
          device_token: deviceToken,
          organization_id: orgIdForToken,
          paired: true,
          idempotent: true,
        })
      }
    }

    // Conflict: Different device trying to claim already-claimed session
    if (session.status === 'claimed' && session.claimed_device_id !== deviceId) {
      // Metrics tracked via pairing_sessions table aggregation
      return NextResponse.json(
        { error: 'Session already claimed by another device', error_code: 'SESSION_ALREADY_CLAIMED' },
        { status: 409 }
      )
    }

    // Revoked sessions cannot be claimed
    if (session.status === 'revoked') {
      return NextResponse.json(
        { error: 'Session revoked', error_code: 'SESSION_REVOKED' },
        { status: 403 }
      )
    }

    // Rate limiting
    const ip = getClientIP(request)
    const userId = session.user_id
    const rateLimit = await checkClaimRateLimit(userId, ip)
    if (!rateLimit.allowed) {
      // Metrics tracked via pairing_sessions table aggregation
      return NextResponse.json(
        {
          error: 'Rate limited',
          error_code: 'RATE_LIMITED',
          retry_after_seconds: rateLimit.retryAfterSeconds,
        },
        { status: 429 }
      )
    }

    // Get or create default organization (invisible to user)
    let orgId: string

    const { data: existingOrgs } = await serviceSupabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', userId)
      .limit(1)

    if (existingOrgs && existingOrgs.length > 0) {
      orgId = existingOrgs[0].organization_id
    } else {
      // Auto-create minimal organization invisibly
      const { data: newOrg, error: orgError } = await serviceSupabase
        .from('organizations')
        .insert({
          name: 'Personal',
          owner_user_id: userId,
        })
        .select()
        .single()

      if (orgError || !newOrg) {
        return NextResponse.json(
          { error: 'Failed to create organization', error_code: 'ORG_CREATION_FAILED' },
          { status: 500 }
        )
      }

      orgId = newOrg.id

      // Add user as owner member
      await serviceSupabase
        .from('organization_members')
        .insert({
          organization_id: orgId,
          user_id: userId,
          role: 'owner',
        })
    }

    // Detect device type from user agent or request
    const userAgent = request.headers.get('user-agent') || ''
    let deviceType = 'chrome_extension'
    if (body.device_type === 'runtime_node' || body.device_type === 'desktop_runtime') {
      deviceType = 'desktop_runtime'
    } else if (userAgent.includes('Edg')) {
      deviceType = 'edge_extension'
    } else if (userAgent.includes('Firefox')) {
      deviceType = 'firefox_extension'
    } else if (userAgent.includes('Mobile') || body.device_type === 'mobile_web') {
      deviceType = 'mobile_web'
    }
    
    // Register device (idempotent upsert)
    const { data: registration, error: regError } = await serviceSupabase
      .from('sidecar_device_registrations')
      .upsert(
        {
          organization_id: orgId,
          user_id: userId,
          device_id: deviceId,
          device_label: deviceLabel || (deviceType === 'mobile_web' ? 'Mobile Web' : 'Chrome Sidecar'),
          device_type: deviceType,
          last_seen_at: new Date().toISOString(),
          revoked_at: null,
        },
        { onConflict: 'organization_id,device_id' }
      )
      .select()
      .single()

    if (regError || !registration) {
      return NextResponse.json(
        { error: 'Failed to register device', error_code: 'DEVICE_REGISTRATION_FAILED' },
        { status: 500 }
      )
    }

    // Generate device token
    const deviceToken = signDeviceToken({ orgId, userId, deviceId })

    // Mark session as claimed (atomic update)
    await serviceSupabase
      .from('pairing_sessions')
      .update({
        status: 'claimed',
        claimed_at: new Date().toISOString(),
        claimed_device_id: deviceId,
        claimed_registration_id: registration.id,
        organization_id: orgId,
        last_seen_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId)
      .eq('status', 'created') // Only update if still 'created' (prevent race conditions)

    // Metrics tracked via pairing_sessions table aggregation
    // Query: SELECT COUNT(*) FROM pairing_sessions WHERE status = 'claimed' AND claimed_at > NOW() - INTERVAL '7 days'

    // SOLO DEFAULT SETTINGS: Create minimal safe scopes for solo users
    try {
      // Check if this is first device for this org (solo user)
      const { data: existingDevices } = await serviceSupabase
        .from('sidecar_device_registrations')
        .select('device_id')
        .eq('organization_id', orgId)
        .neq('device_id', deviceId)
        .limit(1)
      
      const isFirstDevice = !existingDevices || existingDevices.length === 0
      
      if (isFirstDevice) {
        // Create default non-destructive scopes for sidecar plane
        // Non-destructive actions: comment, note, message, attach_reference, repair_drift
        const defaultScopes = {
          allowed_planes: ['sidecar'],
          allowed_action_keys: [
            'comment',
            'note',
            'message',
            'attach_reference',
            'repair_drift',
          ],
        }
        
        await serviceSupabase
          .from('execution_scopes_devices')
          .upsert(
            {
              organization_id: orgId,
              device_id: deviceId,
              scopes_json: defaultScopes,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'organization_id,device_id' }
          )
      }
    } catch (e) {
      // Best-effort; don't fail pairing if scope creation fails
      console.warn('[Pair] Failed to create default scopes:', e)
    }

    // Create first task after pairing (non-destructive, proactive intent)
    try {
      const { createOperationalIntent } = await import('@/lib/intent/resolution-engine')
      const { recordFeedEvent } = await import('@/lib/execution/feed-writer')

      await createOperationalIntent(serviceSupabase, {
        organizationId: orgId,
        subjectType: 'onboarding',
        subjectFingerprint: 'first-device-' + deviceId.slice(0, 8),
        desiredState: 'ready',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        createdVia: 'api',
        isProactive: true,
      })

      // Record feed event (no secrets/PII)
      // DNEL: Ensure feed event triggers for solo pairing too
      await recordFeedEvent(serviceSupabase, {
        organizationId: orgId,
        sourceType: 'runtime',
        humanSummary: 'System is ready to execute safe steps. Choose a subject to begin.',
        status: 'info',
      })
    } catch (e) {
      // Best-effort; don't fail pairing if intent creation fails
      console.warn('[Pair] Failed to create first task:', e)
    }

    return NextResponse.json({
      device_token: deviceToken,
      organization_id: orgId,
      paired: true,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Failed to claim pairing session'
    return NextResponse.json(
      { error: message, error_code: 'INTERNAL_ERROR' },
      { status: 500 }
    )
  }
}
