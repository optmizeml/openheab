/**
 * Execution Feed — Undo: cancel pending execution (not-yet-executed) within safety window.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { respondError } from '@/lib/protocol/respond'
import { recordFeedEvent, FEED_SUMMARIES, verifyUndoToken } from '@/lib/execution/feed-writer'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const { id: organizationId } = await params

    const { data: orgMember } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    if (!orgMember) {
      return respondError('Organization not found or access denied', 403)
    }

    const body = await request.json().catch(() => ({}))
    const eventId = (body.event_id ?? body.eventId) as string
    const undoToken = (body.undo_token ?? body.undoToken) as string

    if (!eventId || !undoToken) {
      return NextResponse.json({ error: 'event_id and undo_token required' }, { status: 400 })
    }

    const serviceSupabase = createServiceClient()
    const { data: event, error: fetchError } = await serviceSupabase
      .from('execution_feed_events')
      .select('id, organization_id, status, undo_until, undo_token_hash, reference_type, reference_id')
      .eq('id', eventId)
      .eq('organization_id', organizationId)
      .single()

    if (fetchError || !event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    const row = event as {
      id: string
      organization_id: string
      status: string
      undo_until: string | null
      undo_token_hash: string | null
      reference_type: string | null
      reference_id: string | null
    }

    if (row.status !== 'pending') {
      return NextResponse.json({ error: 'Cannot undo executed or already cancelled action' }, { status: 400 })
    }

    if (!row.undo_until || !row.undo_token_hash) {
      return NextResponse.json({ error: 'Event not undoable' }, { status: 400 })
    }

    if (new Date(row.undo_until) < new Date()) {
      return NextResponse.json({ error: 'Undo window expired' }, { status: 400 })
    }

    if (!verifyUndoToken(undoToken, row.undo_token_hash)) {
      return NextResponse.json({ error: 'Invalid undo token' }, { status: 400 })
    }

    if (row.reference_type === 'connector_queue' && row.reference_id) {
      await serviceSupabase
        .from('connector_execution_queue')
        .update({
          status: 'skipped_by_contract',
          last_error_code: 'undo',
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.reference_id)
    } else if (row.reference_type === 'sidecar_plan' && row.reference_id) {
      await serviceSupabase
        .from('sidecar_plan_requests')
        .update({
          status: 'cancelled',
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.reference_id)
    }

    await serviceSupabase
      .from('execution_feed_events')
      .update({ status: 'skipped' })
      .eq('id', eventId)

    await recordFeedEvent(serviceSupabase, {
      organizationId,
      sourceType: 'connector',
      humanSummary: FEED_SUMMARIES.undo_cancelled,
      status: 'info',
    }).catch(() => {})

    return NextResponse.json({ ok: true, cancelled: true })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
