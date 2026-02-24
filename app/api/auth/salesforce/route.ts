import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getOAuthRedirectUri } from '@/lib/connectors/oauth-redirect'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const requestHost = request.headers.get('host') ?? new URL(request.url).host
    const redirectUri = process.env.SALESFORCE_REDIRECT_URI || getOAuthRedirectUri('salesforce', requestHost)
    const clientId = process.env.SALESFORCE_CLIENT_ID

    if (!clientId || !redirectUri) {
      return NextResponse.json({ error: 'Salesforce OAuth not configured' }, { status: 500 })
    }

    // Salesforce uses different login URLs (production, sandbox, custom domain)
    const loginUrl = process.env.SALESFORCE_LOGIN_URL || 'https://login.salesforce.com'

    const scopes = [
      'api',
      'refresh_token',
      'offline_access',
    ]

    const authUrl = `${loginUrl}/services/oauth2/authorize?${new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: scopes.join(' '),
      state: user.id, // Pass user ID to verify on callback
    })}`

    return NextResponse.json({ authUrl })
  } catch (error: any) {
    console.error('Salesforce auth error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
