/**
 * ExecutionOS v2.7 — Weekly stability summary. INTERNAL_UI. No secrets, no token fields.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { respondError } from '@/lib/protocol/respond'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

/** Parse week query YYYY-WW (e.g. 2025-06). Default: current ISO week. */
function parseWeek(weekParam: string | null): { year: number; week: number } {
  if (!weekParam || !/^\d{4}-W\d{2}$/.test(weekParam)) {
    const now = new Date()
    const start = new Date(now.getFullYear(), 0, 1)
    const days = Math.floor((now.getTime() - start.getTime()) / (24 * 60 * 60 * 1000))
    const week = Math.ceil((days + start.getDay() + 1) / 7)
    return { year: now.getFullYear(), week }
  }
  const [y, w] = weekParam.split('-').map((s) => parseInt(s.replace('W', ''), 10))
  return { year: y, week: isNaN(w) ? 1 : w }
}

/** Start of ISO week (Monday) for given year and week number. */
function weekStart(year: number, week: number): Date {
  const jan4 = new Date(year, 0, 4)
  const mon = new Date(jan4)
  mon.setDate(jan4.getDate() - (jan4.getDay() || 7) + 1)
  mon.setDate(mon.getDate() + (week - 1) * 7)
  return mon
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const { id: organizationId } = await params
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (!member) {
      return respondError('Organization not found or access denied', 403)
    }

    const { searchParams } = new URL(request.url)
    const weekParam = searchParams.get('week')
    const { year, week } = parseWeek(weekParam)
    const start = weekStart(year, week)
    const end = new Date(start)
    end.setDate(end.getDate() + 7)
    const startIso = start.toISOString()
    const endIso = end.toISOString()
    const weekLabel = `${year}-W${String(week).padStart(2, '0')}`

    const service = createServiceClient()

    const { data: events } = await service
      .from('execution_feed_events')
      .select('status')
      .eq('organization_id', organizationId)
      .gte('created_at', startIso)
      .lt('created_at', endIso)

    const alignments = (events ?? []).filter((e) => (e as { status?: string }).status === 'executed').length
    const conflictsDetected = (events ?? []).filter(
      (e) => ((e as { status?: string }).status === 'blocked' || (e as { status?: string }).status === 'failed')
    ).length

    const { data: driftRows } = await service
      .from('subject_drift')
      .select('subject_hash, drift_status')
    const unresolvedDrift = (driftRows ?? []).filter(
      (r) => (r as { drift_status?: string }).drift_status !== 'aligned'
    ).length

    return NextResponse.json({
      week: weekLabel,
      alignments,
      conflicts_detected: conflictsDetected,
      unresolved_drift: unresolvedDrift,
    })
  } catch (e) {
    console.error('[StabilityWeekly]', e)
    return NextResponse.json({ error: 'Stability summary unavailable' }, { status: 500 })
  }
}
