import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getOAuthRedirectUri, getPublicBaseUrl } from '@/lib/connectors/oauth-redirect'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

function redirectBase(request: Request): string {
  return getPublicBaseUrl(new URL(request.url).host) || 'http://localhost:3000'
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const base = redirectBase(request)

    if (!code || !state) {
      return NextResponse.redirect(`${base}/?error=auth_failed`)
    }

    const supabase = await createClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user || user.id !== state) {
      return NextResponse.redirect(`${base}/?error=unauthorized`)
    }

    const redirectUri = process.env.ZOOM_REDIRECT_URI || getOAuthRedirectUri('zoom', url.host)
    const clientId = process.env.ZOOM_CLIENT_ID
    const clientSecret = process.env.ZOOM_CLIENT_SECRET

    if (!clientId || !clientSecret || !redirectUri) {
      return NextResponse.redirect(`${base}/?error=zoom_not_configured`)
    }

    // Exchange code for token (Zoom uses basic auth)
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
    
    const response = await fetch('https://zoom.us/oauth/token', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      }),
    })

    const data = await response.json()

    if (!response.ok || !data.access_token) {
      console.error('Zoom token exchange failed:', data)
      return NextResponse.redirect(`${base}/?error=zoom_auth_failed`)
    }

    // Get user info
    const userInfoResponse = await fetch('https://api.zoom.us/v2/users/me', {
      headers: {
        Authorization: `Bearer ${data.access_token}`,
      },
    })

    const userInfo = await userInfoResponse.json()

    // Calculate expiration
    const expiresAt = data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000).toISOString()
      : null

    // Save OAuth connection
    await supabase
      .from('oauth_connections')
      .upsert({
        user_id: user.id,
        provider: 'zoom',
        access_token: data.access_token,
        refresh_token: data.refresh_token || null,
        expires_at: expiresAt,
        token_expires_at: expiresAt,
        scopes: data.scope ? data.scope.split(' ') : ['meeting:write', 'meeting:read', 'user:read'],
        email: userInfo.email || null,
        status: 'connected',
      }, {
        onConflict: 'user_id,provider',
      })

    return NextResponse.redirect(`${base}/?connected=zoom`)
  } catch (error: any) {
    console.error('Zoom callback error:', error)
    const base = redirectBase(request)
    const errorMessage = encodeURIComponent(error.message || 'OAuth failed')
    return NextResponse.redirect(`${base}/?error=${errorMessage}`)
  }
}
