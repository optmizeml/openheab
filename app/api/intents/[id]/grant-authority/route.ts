/**
 * ExecutionOS v3.2 — Grant authority. When over free limit creates upgrade_required approval (no block).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { canActivateAdditionalIntent } from '@/lib/monetization/usage-limits'
import { recordFeedEvent } from '@/lib/execution/feed-writer'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: intentId } = await params
    if (!intentId) {
      return NextResponse.json({ error: 'Missing intent id' }, { status: 400 })
    }

    const service = createServiceClient()
    const { data: intent, error: fetchErr } = await service
      .from('intents')
      .select('id, organization_id, subject_type, subject_fingerprint')
      .eq('id', intentId)
      .single()

    if (fetchErr || !intent) {
      return NextResponse.json({ error: 'Intent not found' }, { status: 404 })
    }

    const orgId = (intent as { organization_id: string }).organization_id
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', orgId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!member) {
      return NextResponse.json({ error: 'Organization not found or access denied' }, { status: 403 })
    }

    const allowed = await canActivateAdditionalIntent(service, orgId)
    if (!allowed) {
      const subjectHash = computeSubjectHash('limit', orgId)
      const { id: approvalId } = await createApprovalRequest(service, {
        organization_id: orgId,
        intent_id: intentId,
        subject_type: 'limit',
        subject_fingerprint: orgId,
        subject_hash: subjectHash,
        approval_type: 'upgrade_required',
        requested_action_family: 'maintain_processes',
        reason_code: 'free_tier_limit',
        reason_statement: 'Upgrade required to maintain more processes.',
        explanation: { what: 'Active intent limit reached.', why: 'Upgrade to add more.', next: 'Upgrade in billing.', responsibility: 'User' },
      })
      return NextResponse.json({
        error: 'Upgrade required to maintain more processes.',
        code: 'UPGRADE_REQUIRED',
        approval_id: approvalId,
        redirect_url: '/app/settings/billing',
      }, { status: 200 })
    }

    const now = new Date().toISOString()
    const { error: updateErr } = await service
      .from('intents')
      .update({ authority_granted: true, active: true, updated_at: now })
      .eq('id', intentId)

    if (updateErr) {
      return NextResponse.json({ error: 'Failed to grant authority' }, { status: 500 })
    }

    await recordFeedEvent(service, {
      organizationId: orgId,
      sourceType: 'runtime',
      subjectType: (intent as { subject_type: string }).subject_type,
      subjectFingerprint: (intent as { subject_fingerprint: string }).subject_fingerprint,
      humanSummary: 'Operator is now maintaining this.',
      status: 'info',
    })

    return NextResponse.json({ ok: true, intent_id: intentId })
  } catch (e) {
    console.error('[GrantAuthority]', e)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
