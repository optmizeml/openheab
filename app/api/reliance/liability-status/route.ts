/**
 * LICL — Liability status for SDK / UI. Returns OperationalState with LICL headers.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildLiabilityHeaders } from '@/lib/licl/liability-headers'
import { buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return respondError('Unauthorized', 401)

    const orgId = request.nextUrl.searchParams.get('org') ?? undefined
    let organizationId: string | null = orgId ?? null
    if (!organizationId) {
      const { data: profile } = await supabase
        .from('responsibilities')
        .select('organization_id')
        .eq('user_id', user.id)
        .not('organization_id', 'is', null)
        .limit(1)
        .single()
      organizationId = (profile as any)?.organization_id ?? null
    }

    const fp = organizationId ?? user.id
    if (!organizationId) {
      const headers = buildLiabilityHeaders({ liability: 'not_covered', coverageAmount: 0, policyVersion: '' })
      const state = buildState({
        subject: { type: 'liability', fingerprint: fp },
        state: 'not_covered',
        proof: { chain_proof: { protected: false, coverageAmount: 0, policyVersion: '', reason: 'no_organization' } },
      })
      return NextResponse.json(state, { headers })
    }

    const { data: coverage } = await supabase
      .from('liability_coverages')
      .select('id, max_coverage_amount, deductible, policy_version')
      .eq('organization_id', organizationId)
      .eq('active', true)
      .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
      .order('issued_at', { ascending: false })
      .limit(1)
      .single()

    if (!coverage) {
      const headers = buildLiabilityHeaders({ liability: 'not_covered', coverageAmount: 0, policyVersion: '' })
      const state = buildState({
        subject: { type: 'liability', fingerprint: organizationId },
        state: 'not_covered',
        proof: { chain_proof: { protected: false, coverageAmount: 0, policyVersion: '', reason: 'no_active_coverage' } },
      })
      return NextResponse.json(state, { headers })
    }

    const amount = Math.max(0, Number((coverage as any).max_coverage_amount ?? 0) - Number((coverage as any).deductible ?? 0))
    const headers = buildLiabilityHeaders({
      liability: 'covered',
      coverageAmount: amount,
      policyVersion: (coverage as any).policy_version ?? '',
    })
    const state = buildState({
      subject: { type: 'liability', fingerprint: organizationId },
      state: 'covered',
      proof: {
        chain_proof: {
          protected: true,
          coverageAmount: amount,
          policyVersion: (coverage as any).policy_version ?? '',
          reason: 'eligible',
        },
      },
    })
    return NextResponse.json(state, { headers })
  } catch (e) {
    console.error('[LICL] liability-status failed', e)
    return respondError((e as Error).message, 500)
  }
}
