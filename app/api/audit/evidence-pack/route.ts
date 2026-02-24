/**
 * RRL — Evidence pack request. Returns ledger entries, attestations, verification sources, coverage, claims, signatures.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateEvidencePack } from '@/lib/rrl/evidence-pack'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const orgId = request.nextUrl.searchParams.get('org')
    const start = request.nextUrl.searchParams.get('start')
    const end = request.nextUrl.searchParams.get('end')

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
    if (!organizationId) {
      return NextResponse.json({ error: 'Organization required (org param or user context)' }, { status: 400 })
    }

    const now = new Date()
    const endDate = end ?? now.toISOString().slice(0, 10)
    const startDate = start ?? new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)

    const pack = await generateEvidencePack({
      organizationId,
      startDate,
      endDate,
    })

    return NextResponse.json(pack)
  } catch (e) {
    console.error('[RRL] evidence-pack failed', e)
    return NextResponse.json(
      { error: 'Evidence pack failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
