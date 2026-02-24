/**
 * ExecutionOS v2.3 — Public export for portability. No org identity. No PII. Cacheable.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { getRelianceForSubject } from '@/lib/reliance/engine'
import { getSubjectDrift } from '@/lib/clearing/drift-detection'
import { getCausalChain } from '@/lib/causality/engine'
import { recomputeSubjectState } from '@/lib/replay/recompute-subject'
import { checkPublicRateLimit, getClientIP } from '@/lib/public/rate-limit'

export const dynamic = 'force-dynamic'
export const revalidate = 60

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  try {
    const ip = getClientIP(request)
    const rateLimitCheck = await checkPublicRateLimit('export', ip)
    if (!rateLimitCheck.allowed) {
      return NextResponse.json(
        { error: 'Rate limited', error_code: 'RATE_LIMITED' },
        { status: 429, headers: { 'Retry-After': String(rateLimitCheck.retryAfterSeconds ?? 60) } }
      )
    }

    const { executionEventId } = await params
    if (!executionEventId) {
      return NextResponse.json({ error: 'Missing execution_event_id' }, { status: 400 })
    }

    const event = await getExecutionEvent(executionEventId)
    if (!event.exists || !event.event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    const ev = event.event as { subject_type?: string; subject_fingerprint?: string }
    if (!ev.subject_type || !ev.subject_fingerprint) {
      return NextResponse.json(
        { events: [], causal_links: [], invalidations: [], reliance_snapshot: null, drift_snapshot: null, policy_snapshot: null },
        { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } }
      )
    }

    const subjectHash = computeSubjectHash(ev.subject_type, ev.subject_fingerprint)
    const supabase = createServiceClient()

    const [eventsRows, linksRows, invalRows, reliance, driftStatus, policySnapshot] = await Promise.all([
      supabase.from('causal_events').select('execution_event_id, event_type, finalized_at, canonical').eq('subject_hash', subjectHash).order('finalized_at', { ascending: true }),
      supabase.from('causal_links').select('id, cause_event_id, effect_event_id, relation_type, confidence').eq('subject_hash', subjectHash),
      supabase.from('causal_link_invalidations').select('link_id').then((r) => r.data ?? []),
      getRelianceForSubject(supabase, subjectHash),
      getSubjectDrift(supabase, subjectHash, (await getRelianceForSubject(supabase, subjectHash))?.reliance_level ?? 'verify'),
      recomputeSubjectState(supabase, subjectHash),
    ])

    const invalidSet = new Set((invalRows as { link_id: number }[]).map((x) => x.link_id))
    const causal_links = (linksRows?.data ?? []).filter((l: { id: number }) => !invalidSet.has(l.id))
    const invalidations = invalRows as { link_id: number }[]

    const response = {
      events: eventsRows?.data ?? [],
      causal_links,
      invalidations: invalidations.map((i) => ({ link_id: i.link_id })),
      reliance_snapshot: reliance ? { reliance_level: reliance.reliance_level, reliability_score: reliance.reliability_score, confirmations: reliance.confirmations, conflicts: reliance.conflicts } : null,
      drift_snapshot: { drift_status: driftStatus },
      policy_snapshot: policySnapshot,
    }

    return NextResponse.json(response, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' },
    })
  } catch (e) {
    return NextResponse.json({ error: 'Export unavailable' }, { status: 500 })
  }
}
