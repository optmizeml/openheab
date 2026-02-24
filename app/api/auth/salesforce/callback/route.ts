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

    const redirectUri = process.env.SALESFORCE_REDIRECT_URI || getOAuthRedirectUri('salesforce', url.host)
    const clientId = process.env.SALESFORCE_CLIENT_ID
    const clientSecret = process.env.SALESFORCE_CLIENT_SECRET
    const loginUrl = process.env.SALESFORCE_LOGIN_URL || 'https://login.salesforce.com'

    if (!clientId || !clientSecret || !redirectUri) {
      return NextResponse.redirect(`${base}/?error=salesforce_not_configured`)
    }

    // Exchange code for token
    const response = await fetch(`${loginUrl}/services/oauth2/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        code,
      }),
    })

    const data = await response.json()

    if (!response.ok || !data.access_token) {
      console.error('Salesforce token exchange failed:', data)
      return NextResponse.redirect(`${base}/?error=salesforce_auth_failed`)
    }

    // Get user info to extract email
    const userInfoResponse = await fetch(`${data.instance_url}/services/oauth2/userinfo`, {
      headers: {
        Authorization: `Bearer ${data.access_token}`,
      },
    })

    const userInfo = await userInfoResponse.json().catch(() => ({ email: null }))

    // Calculate expiration
    const expiresAt = data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000).toISOString()
      : null

    // Save OAuth connection (store instance_url in metadata for now, or add column)
    await supabase
      .from('oauth_connections')
      .upsert({
        user_id: user.id,
        provider: 'salesforce',
        access_token: data.access_token,
        refresh_token: data.refresh_token || null,
        expires_at: expiresAt,
        token_expires_at: expiresAt,
        scopes: data.scope ? data.scope.split(' ') : ['api', 'refresh_token', 'offline_access'],
        email: userInfo.email || null,
        metadata: {
          instance_url: data.instance_url,
        },
        status: 'connected',
      }, {
        onConflict: 'user_id,provider',
      })

    return NextResponse.redirect(`${base}/?connected=salesforce`)
  } catch (error: any) {
    console.error('Salesforce callback error:', error)
    const base = redirectBase(request)
    const errorMessage = encodeURIComponent(error.message || 'OAuth failed')
    return NextResponse.redirect(`${base}/?error=${errorMessage}`)
  }
}
