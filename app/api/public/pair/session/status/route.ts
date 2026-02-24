/**
 * PUBLIC PAIR SESSION STATUS — Check if pairing session has been claimed
 * Used by install page to detect successful pairing
 * v1.1: Returns status enum and guidance, validates cookie match
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { errorResponse } from '@/lib/execution-connectors/auth-helpers'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

/**
 * GET /api/public/pair/session/status?session_id=...
 * Checks pairing session status
 * Validates session_id matches cookie (prevents probing)
 * Updates last_seen_at
 * Returns: { status, guidance }
 */
export async function GET(request: NextRequest) {
  try {
    const sessionId = request.nextUrl.searchParams.get('session_id')

    if (!sessionId) {
      return NextResponse.json(
        { error: 'session_id required', error_code: 'VALIDATION_ERROR' },
        { status: 400 }
      )
    }

    // Validate cookie matches session_id (prevents probing)
    const sessionCookie = request.cookies.get('executionos_pair_session')?.value
    if (!sessionCookie || sessionCookie !== sessionId) {
      return NextResponse.json(
        { error: 'Invalid session', error_code: 'INVALID_SESSION' },
        { status: 401 }
      )
    }

    const serviceSupabase = createServiceClient()

    // Auto-expire old sessions
    try {
      await serviceSupabase.rpc('expire_old_pairing_sessions')
    } catch {
      // Best-effort
    }

    const { data: session, error } = await serviceSupabase
      .from('pairing_sessions')
      .select('status, expires_at, claimed_device_id')
      .eq('session_id', sessionId)
      .single()

    if (error || !session) {
      return NextResponse.json({
        status: 'not_found',
        guidance: 'Session not found. Refresh this page.',
      })
    }

    // Update last_seen_at (best-effort)
    try {
      await serviceSupabase
        .from('pairing_sessions')
        .update({ last_seen_at: new Date().toISOString() })
        .eq('session_id', sessionId)
    } catch {
      // Best-effort
    }

    // Check expiration
    if (new Date(session.expires_at) < new Date()) {
      // Auto-mark as expired if not already
      if (session.status === 'created') {
        try {
          await serviceSupabase
            .from('pairing_sessions')
            .update({ status: 'expired' })
            .eq('session_id', sessionId)
        } catch {
          // Best-effort
        }
        // Metrics tracked via pairing_sessions table aggregation
      }
      
      return NextResponse.json({
        status: 'expired',
        guidance: 'Pairing timed out. Keep the extension open and press Pair again.',
      })
    }

    // Map status to guidance
    const statusMap: Record<string, string> = {
      created: 'Open the extension and press Pair',
      claimed: 'Device connected successfully',
      expired: 'Pairing timed out. Keep the extension open and press Pair again.',
      revoked: 'Session revoked. Refresh this page.',
    }

    return NextResponse.json({
      status: session.status,
      guidance: statusMap[session.status] || 'Unknown status',
    })
  } catch (e: unknown) {
    return NextResponse.json({
      status: 'error',
      guidance: 'An error occurred. Refresh this page.',
    })
  }
}
