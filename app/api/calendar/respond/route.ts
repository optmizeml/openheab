export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { generateCalendarResponseDedupeKey } from '@/lib/utils/dedupe-keys'
import { withGoogleApiRetry, categorizeError } from '@/lib/utils/retry'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { eventId, decision } = body // 'accept' | 'decline' | 'tentative'

    if (!eventId || !decision) {
      return NextResponse.json({ error: 'Event ID and decision required' }, { status: 400 })
    }

    // Get calendar event
    const { data: calendarEvent } = await supabase
      .from('calendar_events')
      .select('*')
      .eq('id', eventId)
      .eq('user_id', user.id)
      .single()

    if (!calendarEvent) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    // Generate dedupe key for idempotency check
    const responseStatus = decision === 'accept' ? 'accept' : decision === 'decline' ? 'decline' : 'tentative'
    const dedupeKey = generateCalendarResponseDedupeKey({
      userId: user.id,
      eventId: eventId,
      responseStatus: responseStatus as 'accept' | 'decline' | 'tentative',
    })

    // Check if action already exists and is completed (idempotency)
    const { data: existingAction } = await supabase
      .from('agent_actions')
      .select('id, status')
      .eq('user_id', user.id)
      .eq('dedupe_key', dedupeKey)
      .eq('status', 'completed')
      .single()

    if (existingAction) {
      // Already responded - return success without re-executing
      return NextResponse.json({ success: true, actionId: existingAction.id, decision, message: 'Calendar response already sent' })
    }

    // Get OAuth client
    const oauth2Client = await getGoogleOAuthClient(user.id)
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client })

    // Update event response
    const googleResponseStatus = decision === 'accept' ? 'accepted' : decision === 'decline' ? 'declined' : 'tentative'

    // Get user email (with retry)
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client })
    const getUserInfoResult = await withGoogleApiRetry(
      () => oauth2.userinfo.get(),
      (attempt, error, delayMs) => {
        console.log(`Google OAuth retry ${attempt}: ${error.message}, retrying in ${delayMs}ms`)
      }
    )

    if (!getUserInfoResult.success) {
      const category = getUserInfoResult.finalCategory || categorizeError(getUserInfoResult.error)
      
      if (category === 'auth') {
        return NextResponse.json(
          { error: 'Google authentication failed. Please reconnect your Google account.', requiresReconnect: true },
          { status: 401 }
        )
      }
      
      return NextResponse.json(
        { error: `Failed to get user info: ${getUserInfoResult.error?.message || 'Unknown error'}` },
        { status: 500 }
      )
    }

    const userEmail = getUserInfoResult.data!.data.email

    if (!userEmail) {
      return NextResponse.json({ error: 'Unable to get user email' }, { status: 500 })
    }

    // Update event attendee status (with retry)
    const patchResult = await withGoogleApiRetry(
      () => calendar.events.patch({
        calendarId: 'primary',
        eventId: calendarEvent.external_id,
        requestBody: {
          attendees: [
            ...calendarEvent.attendees.map((a: any) => ({
              email: a.email,
              responseStatus: a.email === userEmail ? googleResponseStatus : a.responseStatus || 'needsAction',
            })),
          ],
        },
        sendUpdates: 'all',
      }),
      (attempt, error, delayMs) => {
        console.log(`Calendar API retry ${attempt}: ${error.message}, retrying in ${delayMs}ms`)
      }
    )

    if (!patchResult.success) {
      const category = patchResult.finalCategory || categorizeError(patchResult.error)
      
      if (category === 'auth') {
        return NextResponse.json(
          { error: 'Google Calendar authentication failed. Please reconnect your Google account.', requiresReconnect: true },
          { status: 401 }
        )
      }
      
      // Log error for observability
      console.error('Calendar respond failed after retries:', patchResult.error)
      
      return NextResponse.json(
        { error: `Failed to update calendar: ${patchResult.error?.message || 'Unknown error'}` },
        { status: 500 }
      )
    }

    // Update database
    await supabase
      .from('calendar_events')
      .update({
        status: googleResponseStatus,
        agent_decision: decision,
      })
      .eq('id', eventId)

    // Log action with completion language (upsert by dedupe_key for idempotency)
    const { data: action } = await supabase
      .from('agent_actions')
      .select('id')
      .eq('user_id', user.id)
      .eq('dedupe_key', dedupeKey)
      .single()

    if (action) {
      // Update existing action
      await supabase
        .from('agent_actions')
        .update({
          status: 'completed',
          user_visible_summary: `${decision === 'accept' ? 'Accepted' : decision === 'decline' ? 'Declined' : 'Tentatively accepted'} meeting "${calendarEvent.title}"`,
          user_visible_why: 'Calendar response sent',
        })
        .eq('id', action.id)
    } else {
      // Create new action (if called directly, not via orchestrator)
      try {
        await supabase.from('agent_actions').insert({
          user_id: user.id,
          agent_name: 'SchedulerAgent',
          action_type: `calendar_${decision}ed`,
          resource_type: 'calendar_event',
          resource_id: eventId,
          explanation: `User ${decision}ed meeting "${calendarEvent.title}"`,
          status: 'completed',
          user_visible_summary: `${decision === 'accept' ? 'Accepted' : decision === 'decline' ? 'Declined' : 'Tentatively accepted'} meeting "${calendarEvent.title}"`,
          user_visible_why: 'Calendar response sent',
          undo_possible: true,
          dedupe_key: dedupeKey,
        })
      } catch (error) {
        // Ignore unique constraint violation (action was created by orchestrator concurrently)
      }
    }

    return NextResponse.json({ success: true, decision })
  } catch (error: any) {
    console.error('Calendar respond error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
