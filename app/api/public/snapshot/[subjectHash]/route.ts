/**
 * ExecutionOS v2.4 — Public stability snapshot by subject_hash. Cacheable. No org identity.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getRelianceForSubject } from '@/lib/reliance/engine'
import { getSubjectDrift } from '@/lib/clearing/drift-detection'
import { getStabilitySignals } from '@/lib/observability/stability-score'
import {
  determineOutcomePolicy,
  type OutcomePolicyContext,
} from '@/lib/policy/outcome-policy'

export const dynamic = 'force-dynamic'
export const revalidate = 60

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ subjectHash: string }> }
) {
  try {
    const { subjectHash } = await params
    if (!subjectHash) {
      return NextResponse.json({ error: 'Missing subject_hash' }, { status: 400 })
    }

    const supabase = createServiceClient()
    const [reliance, subjectRow, eventsRows] = await Promise.all([
      getRelianceForSubject(supabase, subjectHash),
      supabase.from('cross_org_subjects').select('coordination_level').eq('subject_hash', subjectHash).maybeSingle(),
      supabase.from('causal_events').select('id').eq('subject_hash', subjectHash),
    ])
    const reliance_level = (reliance?.reliance_level ?? 'verify') as OutcomePolicyContext['reliance_level']
    const driftStatus = await getSubjectDrift(supabase, subjectHash, reliance_level)
    const coordination_level = ((subjectRow?.data as { coordination_level?: string } | null)?.coordination_level ?? 'isolated') as OutcomePolicyContext['coordination_level']
    const causal_depth = eventsRows?.data?.length ?? 0
    const policy = determineOutcomePolicy({
      drift_status: driftStatus as OutcomePolicyContext['drift_status'],
      reliance_level,
      coordination_level,
      role: 'observer',
      causal_depth,
      conflict_recent: reliance?.conflict_recent ?? false,
      canonical: true,
    })
    const driftEvents30d = 0
    const signals = getStabilitySignals(reliance_level, causal_depth, driftStatus, policy, driftEvents30d)

    const lastEvent = eventsRows?.data?.length
      ? (await supabase
          .from('causal_events')
          .select('finalized_at')
          .eq('subject_hash', subjectHash)
          .order('finalized_at', { ascending: false })
          .limit(1)
          .maybeSingle()).data as { finalized_at?: string } | null
      : null
    const last_updated_at = lastEvent?.finalized_at ?? new Date().toISOString()

    return NextResponse.json(
      {
        stability_score: Math.round(signals.stability_score * 100) / 100,
        drift_rate_30d: Math.round(signals.drift_rate * 100) / 100,
        reliance_level,
        policy,
        last_updated_at,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        },
      }
    )
  } catch {
    return NextResponse.json({ error: 'Snapshot unavailable' }, { status: 500 })
  }
}
