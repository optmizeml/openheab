/**
 * Execution Feed — List recent events (INTERNAL_UI). Optional since=; returns last 200.
 * Pending events with undo_until in future include computed undo_token for client.
 * Filtered by attention level (Trust Acceleration Loop).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { respondError } from '@/lib/protocol/respond'
import { computeUndoToken } from '@/lib/execution/feed-writer'
import { translateReason, feedStatusToReasonCode } from '@/lib/explanation/reason-translator'
import { computeAttentionLevel } from '@/lib/attention/attention-level'
import { shouldShowFeedEvent } from '@/lib/attention/attention-policy'
import { isInterruption } from '@/lib/attention/interruptions'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(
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

    const { searchParams } = new URL(request.url)
    const since = searchParams.get('since')

    let query = supabase
      .from('execution_feed_events')
      .select('id, created_at, source_type, execution_event_id, run_id, intent_id, subject_type, subject_fingerprint, human_summary, machine_state, undo_until, status')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(200)

    if (since) {
      query = query.gte('created_at', since)
    }

    const { data: events, error } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Get attention level for filtering (Trust Acceleration Loop)
    const attentionLevel = await computeAttentionLevel(supabase, organizationId).catch(() => 'observe' as const)

    const now = new Date().toISOString()
    const out = (events ?? [])
      .filter((e: Record<string, unknown>) => {
        // Filter by attention level
        const status = (e.status as string) || 'info'
        const reasonCode = feedStatusToReasonCode(status as 'info' | 'pending' | 'executed' | 'skipped' | 'blocked' | 'failed')
        return shouldShowFeedEvent(attentionLevel, {
          status,
          sourceType: (e.source_type as string) || '',
          humanSummary: (e.human_summary as string) || '',
          machineState: (e.machine_state as Record<string, unknown> | null) || null,
          reasonCode,
        })
      })
      .map((e: Record<string, unknown>) => {
        const ev = { ...e }
        delete ev.undo_token_hash
        if (
          ev.status === 'pending' &&
          ev.undo_until &&
          String(ev.undo_until) > now
        ) {
          ;(ev as Record<string, unknown>).undo_token = computeUndoToken(
            String(ev.id),
            organizationId
          )
        }
        const status = (e.status as string) || 'info'
        const reasonCode = feedStatusToReasonCode(status as 'info' | 'pending' | 'executed' | 'skipped' | 'blocked' | 'failed')
        ;(ev as Record<string, unknown>).reason_code = reasonCode
        ;(ev as Record<string, unknown>).reason_statement = translateReason(reasonCode, reasonCode)
        
        // Add interruption metadata if applicable
        if (isInterruption({
          status,
          sourceType: (e.source_type as string) || '',
          humanSummary: (e.human_summary as string) || '',
          machineState: (e.machine_state as Record<string, unknown> | null) || null,
          reasonCode,
        })) {
          ;(ev as Record<string, unknown>).is_interruption = true
        }

        // v2.7: Optional summary_card for executed events with clearing reference (INTERNAL_UI only)
        if (status === 'executed' && e.execution_event_id) {
          const baseUrl = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://executionos.com')
          const clearingReferenceUrl = `${baseUrl.replace(/\/$/, '')}/api/public/clearing/${e.execution_event_id}`
          ;(ev as Record<string, unknown>).summary_card = {
            whatChanged: (e.human_summary as string) || 'Completed.',
            systemsAlignedCount: null as number | null,
            stabilityScore: null as number | null,
            policyOutcome: null as string | null,
            clearingReferenceUrl,
          }
        }

        return ev
      })

    return NextResponse.json({ events: out })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
