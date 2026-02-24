/**
 * OLT — Public reliance for an execution event. Cacheable; no auth; no org identity.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { getRelianceForSubject } from '@/lib/reliance/engine'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'

export const dynamic = 'force-dynamic'
export const revalidate = 60

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  try {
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
      return NextResponse.json({
        reliance_level: 'verify',
        reliability_score: 0,
        confirmations: 0,
        conflicts: 0,
      }, {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        },
      })
    }

    const subjectHash = computeSubjectHash(ev.subject_type, ev.subject_fingerprint)
    const supabase = createServiceClient()
    const reliance = await getRelianceForSubject(supabase, subjectHash)

    return NextResponse.json(
      {
        reliance_level: reliance?.reliance_level ?? 'verify',
        reliability_score: reliance?.reliability_score ?? 0,
        confirmations: reliance?.confirmations ?? 0,
        conflicts: reliance?.conflicts ?? 0,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        },
      }
    )
  } catch (e) {
    return NextResponse.json({ error: 'Reliance unavailable' }, { status: 500 })
  }
}
