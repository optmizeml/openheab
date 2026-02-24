/**
 * IOSL — Reconciliation API. Returns mismatches between external system state and settlement records.
 * Used to eliminate manual reconciliation.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildDDLHeaders } from '@/lib/ddl/behavior-headers'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export interface ExternalStateItem {
  subject_type: string
  subject_fingerprint: string
  reported_state?: string
  reported_event_type?: string
}

export interface ReconcileMismatch {
  subject_type: string
  subject_fingerprint: string
  kind: 'state_mismatch' | 'missing_settlement' | 'extra_external' | 'finality_mismatch'
  settlement_state?: string
  settlement_event_type?: string
  settlement_finality?: string
  external_state?: string
  settlement_id?: string
}

/**
 * POST body: { organization_id, external_states: ExternalStateItem[] }
 * or GET with query params for org; external_states can be passed as JSON in body for POST.
 */
export async function GET(request: NextRequest) {
  const orgId = request.nextUrl.searchParams.get('org')
  if (!orgId) {
    return NextResponse.json(
      { error: 'Missing org', required: 'org query parameter' },
      { status: 400 }
    )
  }

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: settlements } = await supabase
      .from('settlement_records')
      .select('id, subject_type, subject_fingerprint, event_type, settlement_status, finality_level, authoritative_state_id')
      .or(`org_a_id.eq.${orgId},org_b_id.eq.${orgId}`)
      .eq('settlement_status', 'settled')
      .order('created_at', { ascending: false })

    const list = settlements ?? []
    const bySubject = new Map<string, (typeof list)[number]>()
    for (const s of list) {
      const key = `${(s as any).subject_type}:${(s as any).subject_fingerprint}`
      if (!bySubject.has(key)) bySubject.set(key, s as any)
    }

    const stateIds = [...new Set((settlements ?? []).map((s: any) => s.authoritative_state_id))]
    const { data: states } = stateIds.length
      ? await supabase.from('authoritative_states').select('id, state').in('id', stateIds)
      : { data: [] }
    const stateById = new Map((states ?? []).map((s: any) => [s.id, s.state]))

    const records = (settlements ?? []).map((s: any) => ({
      id: s.id,
      subject_type: s.subject_type,
      subject_fingerprint: s.subject_fingerprint,
      event_type: s.event_type,
      finality_level: s.finality_level,
      settlement_state: stateById.get(s.authoritative_state_id),
    }))

    const finality = records[0]?.finality_level ?? 'soft'
    const ddlHeaders = buildDDLHeaders({ present: true, preferred: true, settlementFinality: finality as 'soft' | 'firm' | 'irreversible' })
    return NextResponse.json(
      {
        organization_id: orgId,
        settlement_count: settlements?.length ?? 0,
        settlements: records.slice(0, 200),
        message: 'POST with body { organization_id, external_states: [{ subject_type, subject_fingerprint, reported_state? }] } to get mismatches.',
      },
      { headers: ddlHeaders }
    )
  } catch (e) {
    console.error('[IOSL] reconcile GET failed', e)
    return NextResponse.json(
      { error: 'Reconciliation failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const organizationId = body.organization_id ?? request.nextUrl.searchParams.get('org')
    const externalStates: ExternalStateItem[] = Array.isArray(body.external_states) ? body.external_states : []

    if (!organizationId) {
      return NextResponse.json(
        { error: 'Missing organization_id', provide: 'body.organization_id or query org' },
        { status: 400 }
      )
    }

    const { data: settlements } = await supabase
      .from('settlement_records')
      .select('id, subject_type, subject_fingerprint, event_type, settlement_status, finality_level, authoritative_state_id')
      .or(`org_a_id.eq.${organizationId},org_b_id.eq.${organizationId}`)
      .eq('settlement_status', 'settled')
      .order('created_at', { ascending: false })

    const stateIds = [...new Set((settlements ?? []).map((s: any) => s.authoritative_state_id))]
    const { data: states } = stateIds.length
      ? await supabase.from('authoritative_states').select('id, state').in('id', stateIds)
      : { data: [] }
    const stateByStateId = new Map((states ?? []).map((s: any) => [s.id, s.state]))

    const settlementByKey = new Map<string, any>()
    for (const s of settlements ?? []) {
      const r = s as any
      const key = `${r.subject_type}:${r.subject_fingerprint}`
      if (!settlementByKey.has(key)) settlementByKey.set(key, { ...r, settlement_state: stateByStateId.get(r.authoritative_state_id) })
    }

    const externalByKey = new Map<string, ExternalStateItem>()
    for (const e of externalStates) {
      const key = `${e.subject_type}:${e.subject_fingerprint}`
      externalByKey.set(key, e)
    }

    const mismatches: ReconcileMismatch[] = []

    for (const [key, settlement] of settlementByKey) {
      const ext = externalByKey.get(key)
      const [subject_type, subject_fingerprint] = key.split(':')
      if (!ext) {
        mismatches.push({
          subject_type,
          subject_fingerprint,
          kind: 'missing_settlement',
          settlement_state: settlement.settlement_state,
          settlement_event_type: settlement.event_type,
          settlement_finality: settlement.finality_level,
          settlement_id: settlement.id,
        })
        continue
      }
      const reported = ext.reported_state ?? ext.reported_event_type
      const ourState = settlement.settlement_state
      if (reported && ourState && reported !== ourState) {
        mismatches.push({
          subject_type,
          subject_fingerprint,
          kind: 'state_mismatch',
          settlement_state: ourState,
          settlement_event_type: settlement.event_type,
          settlement_finality: settlement.finality_level,
          external_state: ext.reported_state,
          settlement_id: settlement.id,
        })
      }
    }

    for (const [key, ext] of externalByKey) {
      if (settlementByKey.has(key)) continue
      const [subject_type, subject_fingerprint] = key.split(':')
      mismatches.push({
        subject_type,
        subject_fingerprint,
        kind: 'extra_external',
        external_state: ext.reported_state,
      })
    }

    const ddlHeaders = buildDDLHeaders({ present: true, preferred: true, settlementFinality: 'soft' })
    return NextResponse.json(
      {
        organization_id: organizationId,
        settlement_count: settlements?.length ?? 0,
        external_count: externalStates.length,
        mismatch_count: mismatches.length,
        mismatches,
      },
      { headers: ddlHeaders }
    )
  } catch (e) {
    console.error('[IOSL] reconcile POST failed', e)
    return NextResponse.json(
      { error: 'Reconciliation failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
