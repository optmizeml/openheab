/**
 * VNEL — Delegation status (for SDK polling until completed/failed).
 * Returns OperationalState with DDL/LICL headers.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getDelegationIntentByTrackingId } from '@/lib/vnel/delegation-service'
import { buildLiabilityHeaders } from '@/lib/licl/liability-headers'
import { buildDDLHeaders } from '@/lib/ddl/behavior-headers'
import { computeAssumedState, computeAuthorityStage } from '@/lib/assumption/assumption-engine'
import { buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

const subject = (trackingId: string) => ({ type: 'delegation' as const, fingerprint: trackingId })

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ trackingId: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return respondError('Unauthorized', 401)

    const { trackingId } = await params
    if (!trackingId) return respondError('Missing tracking_id', 400)

    const intent = await getDelegationIntentByTrackingId(trackingId)
    if (!intent) return respondError('Not found', 404)

    // SECTION 2: Delegate Status Finality Contract
    let settlementFinality: 'soft' | 'firm' | 'irreversible' = 'soft'
    let settlementPending = false
    let fastPathAllowed = false

    if (intent.status !== 'completed') {
      const liabilityHeaders = buildLiabilityHeaders({ liability: 'not_covered', coverageAmount: 0, policyVersion: '' })
      const ddlHeaders = buildDDLHeaders({ present: true, preferred: true, settlementFinality: 'soft' })
      const state = buildState({
        subject: subject(trackingId),
        state: intent.status,
        finality: 'soft',
        effective_at: intent.completed_at ?? new Date().toISOString(),
        proof: { chain_proof: { run_id: intent.run_id, final_state: intent.final_state } },
      })
      return NextResponse.json(state, { headers: { ...liabilityHeaders, ...ddlHeaders } })
    }

    // Completed — check for settlement
    if (intent.organization_id && intent.subject_type && intent.subject_fingerprint) {
      const { data: settlement } = await supabase
        .from('settlement_records')
        .select('finality_level, settlement_status')
        .or(`org_a_id.eq.${intent.organization_id},org_b_id.eq.${intent.organization_id}`)
        .eq('subject_type', intent.subject_type)
        .eq('subject_fingerprint', intent.subject_fingerprint)
        .order('settled_at', { ascending: false })
        .limit(1)
        .single()

      if (settlement && (settlement as any).settlement_status === 'settled') {
        settlementFinality = (settlement as any).finality_level ?? 'soft'
        settlementPending = false
        const { shouldDisableFastPath } = await import('@/lib/convergence/penalties')
        const fastPathDisabled = await shouldDisableFastPath({
          organizationId: intent.organization_id ?? undefined,
          externalSystem: intent.external_system ?? undefined,
          workflowName: intent.workflow_name ?? undefined,
        })
        fastPathAllowed = settlementFinality === 'irreversible' && !fastPathDisabled
      } else {
        settlementFinality = 'soft'
        settlementPending = true
        fastPathAllowed = false
      }
    }

    const assumedState = computeAssumedState(settlementFinality)
    const authorityStage = intent.organization_id && intent.external_system && intent.workflow_name
      ? await computeAuthorityStage({
          organizationId: intent.organization_id,
          externalSystem: intent.external_system,
          workflowName: intent.workflow_name,
        })
      : 'advisory'

    const liabilityHeaders = buildLiabilityHeaders({ liability: 'not_covered', coverageAmount: 0, policyVersion: '' })
    const ddlHeaders = buildDDLHeaders({
      present: true,
      preferred: true,
      settlementFinality,
      assumedState,
      skipExecution: assumedState,
      authorityStage,
    })
    const state = buildState({
      subject: subject(trackingId),
      state: intent.final_state ?? intent.status,
      finality: settlementFinality,
      assumed: assumedState,
      authority_stage: authorityStage,
      effective_at: intent.completed_at ?? new Date().toISOString(),
      proof: {
        chain_proof: {
          run_id: intent.run_id,
          completed_at: intent.completed_at,
          settlement_pending: settlementPending,
          fast_path_allowed: fastPathAllowed,
        },
      },
    })
    return NextResponse.json(state, { headers: { ...liabilityHeaders, ...ddlHeaders } })
  } catch (e) {
    console.error('[VNEL] delegate/status failed', e)
    return respondError((e as Error).message, 500)
  }
}
