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
    const redirectUri = process.env.SLACK_REDIRECT_URI || getOAuthRedirectUri('slack', requestHost)
    if (!redirectUri) {
      return NextResponse.json({ error: 'Slack OAuth redirect URI not configured' }, { status: 500 })
    }

    const scopes = ['channels:read', 'chat:write', 'im:read', 'im:write', 'users:read']
    const clientId = process.env.SLACK_CLIENT_ID
    const authUrl = `https://slack.com/oauth/v2/authorize?client_id=${clientId}&scope=${scopes.join(',')}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${user.id}`

    return NextResponse.json({ authUrl })
  } catch (error: any) {
    console.error('Slack auth error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
