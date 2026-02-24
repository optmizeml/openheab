/**
 * DOP — Public outcome policy for an execution event. Cacheable; no auth; no org identity.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { computeSubjectHash, computeOrgIdHash } from '@/lib/coordination/subject-hash'
import { getRelianceForSubject } from '@/lib/reliance/engine'
import { getCausalChain } from '@/lib/causality/engine'
import { getSubjectDrift } from '@/lib/clearing/drift-detection'
import {
  determineOutcomePolicy,
  getPolicyExplanation,
  type OutcomePolicyContext,
} from '@/lib/policy/outcome-policy'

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

    const ev = event.event as {
      subject_type?: string
      subject_fingerprint?: string
      organization_id?: string
      canonical?: boolean
    }
    if (!ev.subject_type || !ev.subject_fingerprint) {
      const policy = 'ignore'
      const explanation = getPolicyExplanation(policy)
      return NextResponse.json(
        { policy, explanation: explanation.slice(0, 120) },
        {
          headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' },
        }
      )
    }

    const subjectHash = computeSubjectHash(ev.subject_type, ev.subject_fingerprint)
    const supabase = createServiceClient()

    const [reliance, subjectRow, roleRows, chain] = await Promise.all([
      getRelianceForSubject(supabase, subjectHash),
      supabase.from('cross_org_subjects').select('coordination_level').eq('subject_hash', subjectHash).maybeSingle(),
      supabase.from('subject_role_memory').select('org_id_hash, role').eq('subject_hash', subjectHash),
      getCausalChain(supabase, executionEventId),
    ])

    const drift_status = await getSubjectDrift(supabase, subjectHash, reliance?.reliance_level ?? 'verify')
    const coordination_level = ((subjectRow as { data?: { coordination_level?: string } | null })?.data?.coordination_level ?? 'isolated') as OutcomePolicyContext['coordination_level']
    const roleRowsList = ((roleRows as { data?: unknown })?.data ?? []) as Array<{ org_id_hash: string; role: string | null }>
    const orgHash = ev.organization_id ? computeOrgIdHash(ev.organization_id) : null
    const localRole = orgHash ? roleRowsList.find((r) => r.org_id_hash === orgHash)?.role ?? 'observer' : 'observer'
    const role = (localRole === 'executor' || localRole === 'confirmer' || localRole === 'observer'
      ? localRole
      : 'observer') as OutcomePolicyContext['role']
    const causal_depth = (chain?.upstream?.length ?? 0) + (chain?.downstream?.length ?? 0)
    const reliance_level = (reliance?.reliance_level ?? 'verify') as OutcomePolicyContext['reliance_level']
    const conflict_recent = reliance?.conflict_recent ?? false
    const canonical = ev.canonical === true

    const policy = determineOutcomePolicy({
      drift_status: drift_status as OutcomePolicyContext['drift_status'],
      reliance_level,
      coordination_level,
      role,
      causal_depth,
      conflict_recent,
      canonical,
    })
    const explanation = getPolicyExplanation(policy).slice(0, 120)

    return NextResponse.json(
      { policy, explanation },
      {
        headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' },
      }
    )
  } catch (e) {
    return NextResponse.json({ error: 'Policy unavailable' }, { status: 500 })
  }
}
