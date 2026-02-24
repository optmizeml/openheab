import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { google } from 'googleapis'
import { getOAuthRedirectUri, getPublicBaseUrl } from '@/lib/connectors/oauth-redirect'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

function redirectBase(request: Request): string {
  const base = getPublicBaseUrl(new URL(request.url).host)
  return base || 'http://localhost:3000'
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state') // user ID
    const base = redirectBase(request)

    if (!code || !state) {
      return NextResponse.redirect(`${base}/?error=auth_failed`)
    }

    const supabase = await createClient()

    // Verify user
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || user.id !== state) {
      return NextResponse.redirect(`${base}/?error=unauthorized`)
    }

    const requestHost = url.host
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || getOAuthRedirectUri('google', requestHost) || undefined
    if (!redirectUri) {
      console.error('Google OAuth: GOOGLE_REDIRECT_URI or NEXT_PUBLIC_APP_URL not set')
      return NextResponse.redirect(`${base}/?error=config`)
    }
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      redirectUri
    )

    const { tokens } = await oauth2Client.getToken(code)

    if (!tokens.access_token) {
      return NextResponse.redirect(`${base}/?error=no_token`)
    }

    // Get user email
    oauth2Client.setCredentials(tokens)
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client })
    const userInfo = await oauth2.userinfo.get()

    // Save OAuth connection
    const expiresAt = tokens.expiry_date 
      ? new Date(tokens.expiry_date).toISOString()
      : null

    const scopesArray = typeof tokens.scope === 'string'
      ? (tokens.scope || '').split(' ').filter(Boolean)
      : Array.isArray(tokens.scope)
        ? tokens.scope
        : []
    await supabase
      .from('oauth_connections')
      .upsert({
        user_id: user.id,
        provider: 'google',
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token || null,
        token_expires_at: expiresAt,
        scopes: scopesArray,
        email: userInfo.data.email || null,
      }, {
        onConflict: 'user_id,provider',
      })

    // Resume most recent run waiting on this connector (run_waits)
    const { data: waitRow } = await supabase
      .from('run_waits')
      .select('run_id')
      .eq('user_id', user.id)
      .eq('connector_id', 'google')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (waitRow?.run_id) {
      try {
        const { resumeRun } = await import('@/lib/executeos/resume-run')
        await resumeRun(waitRow.run_id, user.id)
      } catch (e) {
        console.warn('Google callback: resume run failed', (e as Error).message)
      }
    }

    return NextResponse.redirect(`${base}/?connected=google`)
  } catch (error: any) {
    console.error('Google callback error:', error)
    const base = redirectBase(request)
    const errorMessage = encodeURIComponent(error.message || 'OAuth failed')
    return NextResponse.redirect(`${base}/?error=${errorMessage}`)
  }
}
