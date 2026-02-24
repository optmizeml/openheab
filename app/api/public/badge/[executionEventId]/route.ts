/**
 * ExecutionOS v2.4 — Embeddable verification badge. SVG. No org identity. Cacheable.
 * States: Verified | Drift detected | Reconciliation required | Stable (trusted)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { getRelianceForSubject } from '@/lib/reliance/engine'
import { getSubjectDrift } from '@/lib/clearing/drift-detection'
import {
  determineOutcomePolicy,
  type OutcomePolicyContext,
} from '@/lib/policy/outcome-policy'

export const dynamic = 'force-dynamic'
export const revalidate = 60

function badgeState(
  policy: string,
  driftStatus: string,
  relianceLevel: string
): 'Verified' | 'Drift detected' | 'Reconciliation required' | 'Stable (trusted)' {
  if (policy === 'reconcile') return 'Reconciliation required'
  if (driftStatus !== 'aligned') return 'Drift detected'
  if (relianceLevel === 'trusted') return 'Stable (trusted)'
  return 'Verified'
}

function svg(label: string): string {
  const w = 140
  const h = 24
  const colors: Record<string, string> = {
    Verified: '#22c55e',
    'Drift detected': '#f59e0b',
    'Reconciliation required': '#ef4444',
    'Stable (trusted)': '#3b82f6',
  }
  const fill = colors[label] ?? '#6b7280'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" rx="4" fill="${fill}" opacity="0.15"/>
  <text x="10" y="16" font-family="system-ui,sans-serif" font-size="11" font-weight="600" fill="${fill}">ExecutionOS · ${label}</text>
</svg>`
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  try {
    const { executionEventId } = await params
    if (!executionEventId) {
      return new NextResponse('Bad Request', { status: 400 })
    }

    const event = await getExecutionEvent(executionEventId)
    if (!event.exists || !event.event) {
      return new NextResponse('Not Found', { status: 404 })
    }

    const ev = event.event as { subject_type?: string; subject_fingerprint?: string }
    if (!ev.subject_type || !ev.subject_fingerprint) {
      const body = svg('Verified')
      return new NextResponse(body, {
        headers: {
          'Content-Type': 'image/svg+xml',
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        },
      })
    }

    const subjectHash = computeSubjectHash(ev.subject_type, ev.subject_fingerprint)
    const supabase = createServiceClient()
    const reliance = await getRelianceForSubject(supabase, subjectHash)
    const driftStatus = await getSubjectDrift(supabase, subjectHash, reliance?.reliance_level ?? 'verify')
    const reliance_level = (reliance?.reliance_level ?? 'verify') as OutcomePolicyContext['reliance_level']
    const { data: subjectRow } = await supabase
      .from('cross_org_subjects')
      .select('coordination_level')
      .eq('subject_hash', subjectHash)
      .maybeSingle()
    const coordination_level = (subjectRow?.coordination_level ?? 'isolated') as OutcomePolicyContext['coordination_level']
    const policy = determineOutcomePolicy({
      drift_status: driftStatus as OutcomePolicyContext['drift_status'],
      reliance_level,
      coordination_level,
      role: 'observer',
      causal_depth: 0,
      conflict_recent: false,
      canonical: true,
    })

    const label = badgeState(policy, driftStatus, reliance_level)
    const body = svg(label)
    return new NextResponse(body, {
      headers: {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
      },
    })
  } catch {
    return new NextResponse('Badge unavailable', { status: 500 })
  }
}
