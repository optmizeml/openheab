/**
 * ExecutionOS v3.2 — Deny operator approval (INTERNAL_UI). Idempotent. Sets intent escalation_mode if needed.
 * V13.3: suggest_autofix deny records feed "Left unchanged." and solo_autofix_dismissed.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { getApprovalById, denyRequest } from '@/lib/operator/approvals'
import { recordFeedEvent } from '@/lib/execution/feed-writer'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; approvalId: string }> }
) {
  try {
    const { id: organizationId, approvalId } = await params
    await requireOrgMembership(organizationId)
    const service = createServiceClient()

    const row = await getApprovalById(service, organizationId, approvalId)
    if (!row || row.status !== 'pending') {
      return NextResponse.json({ ok: true })
    }

    const ok = await denyRequest(service, organizationId, approvalId)
    if (row.approval_type === 'suggest_autofix') {
      await recordGrowthEvent(service, organizationId, 'solo_autofix_dismissed').catch(() => {})
      await recordFeedEvent(service, {
        organizationId,
        sourceType: 'autopilot',
        subjectType: row.subject_type,
        subjectFingerprint: row.subject_fingerprint,
        humanSummary: 'Left unchanged.',
        status: 'skipped',
      }).catch(() => {})
    }
    if (row.intent_id) {
      await service
        .from('intents')
        .update({ escalation_mode: 'notify', updated_at: new Date().toISOString() })
        .eq('id', row.intent_id)
        .eq('organization_id', organizationId)
    }
    return NextResponse.json({ ok })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Deny failed'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return NextResponse.json({ error: message }, { status: 403 })
    }
    return NextResponse.json({ error: 'Deny failed' }, { status: 500 })
  }
}
