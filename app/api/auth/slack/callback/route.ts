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

    const redirectUri = process.env.SLACK_REDIRECT_URI || getOAuthRedirectUri('slack', url.host)
    if (!redirectUri) {
      return NextResponse.redirect(`${base}/?error=config`)
    }

    const response = await fetch('https://slack.com/api/oauth.v2.access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.SLACK_CLIENT_ID!,
        client_secret: process.env.SLACK_CLIENT_SECRET!,
        code,
        redirect_uri: redirectUri,
      }),
    })

    const data = await response.json()

    if (!data.ok || !data.access_token) {
      return NextResponse.redirect(`${base}/?error=slack_auth_failed`)
    }

    // Get user info
    const userInfoResponse = await fetch('https://slack.com/api/users.identity', {
      headers: { Authorization: `Bearer ${data.access_token}` },
    })
    const userInfo = await userInfoResponse.json()

    // Save OAuth connection
    await supabase
      .from('oauth_connections')
      .upsert({
        user_id: user.id,
        provider: 'slack',
        access_token: data.access_token,
        refresh_token: data.refresh_token || null,
        token_expires_at: null, // Slack tokens don't expire by default
        scopes: data.scope?.split(',') || [],
        email: userInfo.user?.email || null,
      }, {
        onConflict: 'user_id,provider',
      })

    return NextResponse.redirect(`${base}/?connected=slack`)
  } catch (error: any) {
    console.error('Slack callback error:', error)
    const base = redirectBase(request)
    const errorMessage = encodeURIComponent(error.message || 'OAuth failed')
    return NextResponse.redirect(`${base}/?error=${errorMessage}`)
  }
}
