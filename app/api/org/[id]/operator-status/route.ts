/**
 * ExecutionOS v3.1 — Operator status. State from drift, reliance, coordination, active. No PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { respondError } from '@/lib/protocol/respond'
import { computeIntentState } from '@/lib/operator/operator-state'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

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

    const service = createServiceClient()
    const { data: intents } = await service
      .from('intents')
      .select('id, organization_id, subject_hash, subject_type, subject_fingerprint, active, authority_granted')
      .eq('organization_id', organizationId)
      .or('active.eq.true,authority_granted.eq.true')
      .order('updated_at', { ascending: false })
      .limit(50)

    if (!intents?.length) {
      return NextResponse.json([])
    }

    const intentList = intents as Array<{
      id: string
      organization_id: string
      subject_hash: string
      subject_type: string
      subject_fingerprint?: string
      active: boolean
      authority_granted: boolean
    }>

    const statuses = await Promise.all(
      intentList.map(async (intent) => {
        let lastFeedSummary: string | null = null
        const { data: lastFeed } = await service
          .from('execution_feed_events')
          .select('human_summary')
          .eq('organization_id', organizationId)
          .eq('subject_type', intent.subject_type)
          .eq('subject_fingerprint', intent.subject_fingerprint ?? '')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (lastFeed?.human_summary) lastFeedSummary = lastFeed.human_summary as string

        const { count: interruptionsCount } = await service
          .from('execution_feed_events')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', organizationId)
          .eq('subject_type', intent.subject_type)
          .eq('subject_fingerprint', intent.subject_fingerprint ?? '')
          .eq('status', 'blocked')
          .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())

        return computeIntentState(service, intent, {
          lastFeedSummary,
          interruptionsCount: interruptionsCount ?? 0,
        })
      })
    )

    return NextResponse.json(statuses)
  } catch (e) {
    console.error('[OperatorStatus]', e)
    return NextResponse.json({ error: 'Operator status unavailable' }, { status: 500 })
  }
}
