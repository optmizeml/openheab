export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { SchedulerAgent } from '@/lib/agents/scheduler-agent'
import { google } from 'googleapis'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get OAuth connection
    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('access_token, refresh_token')
      .eq('user_id', user.id)
      .eq('provider', 'google')
      .single()

    if (!oauth) {
      return NextResponse.json({ error: 'Google Calendar not connected' }, { status: 400 })
    }

    // Get identity profile
    const { data: profile } = await supabase
      .from('identity_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'Identity profile not found' }, { status: 400 })
    }

    // Initialize Calendar API with token refresh
    const { getGoogleOAuthClient } = await import('@/lib/google/oauth')
    const oauth2Client = await getGoogleOAuthClient(user.id)
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client })

    // Get upcoming events
    const now = new Date()
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)

    const response = await calendar.events.list({
      calendarId: 'primary',
      timeMin: now.toISOString(),
      timeMax: weekFromNow.toISOString(),
      maxResults: 50,
      singleEvents: true,
      orderBy: 'startTime',
    })

    const events = response.data.items || []
    const schedulerAgent = new SchedulerAgent({ userId: user.id, identity: profile })

    for (const event of events) {
      if (!event.id || !event.start?.dateTime) continue

      // Check if event already exists
      const { data: existing } = await supabase
        .from('calendar_events')
        .select('id')
        .eq('user_id', user.id)
        .eq('external_id', event.id)
        .single()

      if (existing) continue

      // Save event
      const { data: calendarEvent } = await supabase
        .from('calendar_events')
        .insert({
          user_id: user.id,
          external_id: event.id,
          title: event.summary || 'Untitled Event',
          description: event.description || null,
          start_time: event.start.dateTime,
          end_time: event.end?.dateTime || event.start.dateTime,
          location: event.location || null,
          attendees: (event.attendees || []).map(a => ({
            email: a.email || '',
            name: a.displayName || undefined,
          })),
          status: 'pending',
        })
        .select()
        .single()

      if (calendarEvent && event.organizer?.self !== true) {
        // Evaluate meeting request
        const decision = await schedulerAgent.evaluateMeeting(calendarEvent as any)

        // Update event with decision
        await supabase
          .from('calendar_events')
          .update({
            agent_decision: decision,
            status: decision === 'accept' ? 'accepted' : decision === 'reject' ? 'declined' : 'needs_action',
          })
          .eq('id', calendarEvent.id)

        // In production, would actually accept/reject via Calendar API
        // if (decision === 'accept') {
        //   await calendar.events.patch({
        //     calendarId: 'primary',
        //     eventId: event.id,
        //     requestBody: { attendees: [{ ... }] }
        //   })
        // }
      }
    }

    return NextResponse.json({ synced: events.length })
  } catch (error: any) {
    console.error('Calendar sync error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
