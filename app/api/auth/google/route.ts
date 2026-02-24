import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { google } from 'googleapis'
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
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || getOAuthRedirectUri('google', requestHost) || undefined
    if (!redirectUri) {
      return NextResponse.json({ error: 'Google OAuth redirect URI not configured' }, { status: 500 })
    }
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      redirectUri
    )

    const scopes = [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.modify', // For label, archive, mark read/unread
      'https://www.googleapis.com/auth/calendar.readonly',
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/drive.file', // For Drive/Docs
      'https://www.googleapis.com/auth/drive.appdata', // For Drive app data
      'https://www.googleapis.com/auth/spreadsheets', // For Sheets
    ]

    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent',
      state: user.id, // Pass user ID to verify on callback
    })

    return NextResponse.json({ authUrl })
  } catch (error: any) {
    console.error('Google auth error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
