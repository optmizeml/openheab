/**
 * ZERO-TOUCH EXECUTION CONNECTORS — OAuth Callback
 * GET /api/connectors/[provider]/callback?code=...&state=...
 * Validates HMAC state + TTL, exchanges code, encrypts tokens, upserts org_connections, redirects.
 */

import { NextRequest, NextResponse } from 'next/server'
import { verifyState } from '@/lib/execution-connectors/oauth-state-hmac'
import { handleOAuthCallback } from '@/lib/execution-connectors/oauth'
import { errorResponse } from '@/lib/execution-connectors/auth-helpers'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ system: string }> }
) {
  try {
    const { system } = await params
    const searchParams = request.nextUrl.searchParams
    const provider = system.toLowerCase()

    const code = searchParams.get('code')
    const stateToken = searchParams.get('state')
    const errorParam = searchParams.get('error')

    if (errorParam) {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || ''
      return NextResponse.redirect(
        `${baseUrl}/org/integrations/connectors?error=${encodeURIComponent(errorParam)}`
      )
    }

    if (!code || !stateToken) {
      return errorResponse('Missing code or state', 400)
    }

    const state = verifyState(stateToken)
    if (!state || state.provider !== provider) {
      return errorResponse('Invalid or expired state', 400)
    }

    await handleOAuthCallback(provider, state.orgId, code, stateToken)

    const base = request.nextUrl.origin || process.env.NEXT_PUBLIC_APP_URL || ''
    const returnUrl = state.returnTo.startsWith('http') ? new URL(state.returnTo) : new URL(state.returnTo, base)
    returnUrl.searchParams.set('connected', provider)
    return NextResponse.redirect(returnUrl.toString())
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Callback failed'
    console.error('[Connectors] OAuth callback failed:', err)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || ''
    return NextResponse.redirect(
      `${baseUrl}/org/integrations/connectors?error=${encodeURIComponent(msg)}`
    )
  }
}
