/**
 * PUBLIC PAIR SESSION — Create pairing session for seamless device pairing
 * Returns session_id and stores httpOnly cookie for secure handshake
 * TTL: 60 seconds, single-use, device-scoped
 * v1.1: Rate limiting, session reuse, client hints
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { randomBytes } from 'crypto'
import { errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { checkSessionCreateRateLimit, getClientIP, hashIP } from '@/lib/pairing/rate-limit'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

const SESSION_TTL_SECONDS = 60

/**
 * POST /api/public/pair/session
 * Creates a pairing session for seamless device pairing
 * Requires authenticated session cookie
 * Returns: { session_id, expires_in: 60 }
 * Sets httpOnly cookie: executionos_pair_session
 * 
 * If valid unclaimed session exists, reuses it instead of creating new one
 */
export async function POST(request: NextRequest) {
  try {
    // Require authentication
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return errorResponse('Authentication required', 401)
    }

    const serviceSupabase = createServiceClient()

    // Check for existing valid unclaimed session
    const existingCookie = request.cookies.get('executionos_pair_session')?.value
    if (existingCookie) {
      const { data: existing } = await serviceSupabase
        .from('pairing_sessions')
        .select('session_id, expires_at, status')
        .eq('session_id', existingCookie)
        .eq('user_id', user.id)
        .single()

      if (existing && existing.status === 'created' && new Date(existing.expires_at) > new Date()) {
        // Reuse existing session
        await serviceSupabase
          .from('pairing_sessions')
          .update({ last_seen_at: new Date().toISOString() })
          .eq('session_id', existingCookie)

        return NextResponse.json({
          session_id: existingCookie,
          expires_in: SESSION_TTL_SECONDS,
          reused: true,
        })
      }
    }

    // Rate limiting
    const ip = getClientIP(request)
    const rateLimit = await checkSessionCreateRateLimit(user.id, ip)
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

    // Generate session ID
    const sessionId = randomBytes(16).toString('hex')
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000)

    // Extract client hint
    const userAgent = request.headers.get('user-agent') || ''
    const clientHint = userAgent.includes('Chrome') && userAgent.includes('Extension') ? 'chrome_extension' : 'install_page'

    // Store session in database
    await serviceSupabase
      .from('pairing_sessions')
      .insert({
        session_id: sessionId,
        user_id: user.id,
        expires_at: expiresAt.toISOString(),
        status: 'created',
        client_hint: clientHint,
        ip_hash: ip ? hashIP(ip, 'session_create') : null,
      })

    // Metrics tracked via pairing_sessions table aggregation (no-op here)
    // Query: SELECT COUNT(*) FROM pairing_sessions WHERE status = 'created' AND created_at > NOW() - INTERVAL '7 days'

    // Set httpOnly cookie
    const response = NextResponse.json({
      session_id: sessionId,
      expires_in: SESSION_TTL_SECONDS,
    })

    response.cookies.set('executionos_pair_session', sessionId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: SESSION_TTL_SECONDS,
      path: '/',
    })

    return response
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Failed to create pairing session'
    return errorResponse(message, 400)
  }
}
