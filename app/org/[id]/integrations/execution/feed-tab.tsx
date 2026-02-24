/**
 * Feed tab — execution activity. Calm infrastructure: plain list, no charts.
 */

import { createClient } from '@/lib/supabase/server'
import { computeUndoToken } from '@/lib/execution/feed-writer'
import Link from 'next/link'

export async function FeedTab({ organizationId }: { organizationId: string }) {
  const supabase = await createClient()
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  let query = supabase
    .from('execution_feed_events')
    .select('id, created_at, source_type, execution_event_id, run_id, intent_id, subject_type, subject_fingerprint, human_summary, machine_state, undo_until, status')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(200)
    .gte('created_at', since)

  const { data: events, error } = await query

  if (error) {
    return <div className="text-sm text-slate-500">Error loading feed</div>
  }

  const now = new Date().toISOString()
  const eventsWithTokens = (events ?? []).map((e: Record<string, unknown>) => {
    const ev = { ...e }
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
    return ev
  })

  return (
    <ul className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
      {!eventsWithTokens || eventsWithTokens.length === 0 ? (
        <li className="px-4 py-3 text-sm text-slate-500">No activity yet.</li>
      ) : (
        (eventsWithTokens as Array<{
          id: string
          created_at: string
          source_type: string
          execution_event_id: string | null
          subject_type: string | null
          subject_fingerprint: string | null
          human_summary: string
          status: string
        }>).slice(0, 100).map((ev) => (
          <li key={ev.id} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-xs text-slate-500">{new Date(ev.created_at).toLocaleString()}</span>
              <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{ev.source_type}</span>
              <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{ev.status}</span>
              <span className="text-sm text-slate-700">{ev.human_summary}</span>
              {ev.execution_event_id && (
                <Link href={`/verify/event/${ev.execution_event_id}`} className="text-xs underline text-slate-600">
                  Verify
                </Link>
              )}
              {ev.subject_type && ev.subject_fingerprint && (
                <span className="text-xs text-slate-500">
                  {ev.subject_type} / {ev.subject_fingerprint.slice(0, 8)}…
                </span>
              )}
            </div>
          </li>
        ))
      )}
    </ul>
  )
}
