/**
 * ExecutionOS V5.1 — Approval inbox. Cards with calm microcopy. Authority compression for Growth+.
 */

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { redirect } from 'next/navigation'
import { listPendingApprovals } from '@/lib/operator/approvals'
import { ApprovalCards } from '@/components/operator/approval-cards'
import { getUserPlan } from '@/lib/billing/plans'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

export const dynamic = 'force-dynamic'

export default async function ApprovalsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  const orgId = (member as { organization_id?: string } | null)?.organization_id
  if (!orgId) {
    return (
      <main className="min-h-screen bg-white p-4 sm:p-6 max-w-lg mx-auto">
        <p className="text-base font-medium text-slate-900 mb-4" role="status">Action required.</p>
        <p className="text-sm text-slate-500">No organization. Join an organization to see approvals.</p>
      </main>
    )
  }

  const service = createServiceClient()
  const [pending, plan] = await Promise.all([
    listPendingApprovals(service, orgId, 50),
    getUserPlan(user.id),
  ])
  
  // V5.2: Track approval shown
  if (pending.length > 0) {
    await recordGrowthEvent(service, orgId, 'approval_shown').catch(() => {})
  }
  
  // V5.2: Check for authority upgrade nudge (Free tier, same action_family ≥ 3 times)
  let showAuthorityNudge = false
  if (plan.tier === 'FREE' && pending.length > 0) {
    const actionFamilyCounts = new Map<string, number>()
    const { data: recentApprovals } = await service
      .from('operator_approvals')
      .select('requested_action_family')
      .eq('organization_id', orgId)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(10)
    if (recentApprovals) {
      recentApprovals.forEach((a: { requested_action_family?: string }) => {
        const family = a.requested_action_family ?? ''
        actionFamilyCounts.set(family, (actionFamilyCounts.get(family) ?? 0) + 1)
      })
      const pendingFamily = pending[0]?.requested_action_family
      if (pendingFamily && (actionFamilyCounts.get(pendingFamily) ?? 0) >= 3) {
        showAuthorityNudge = true
      }
    }
  }
  
  const items = pending.map((row) => ({
    id: row.id,
    subject_type: row.subject_type,
    approval_type: row.approval_type,
    reason_statement: row.reason_statement,
    explanation: row.explanation ?? {},
    requested_action_family: row.requested_action_family,
  }))
  const isGrowthOrHigher = plan.tier !== 'FREE'

  return (
    <main className="min-h-screen bg-white p-4 sm:p-6 max-w-lg mx-auto">
      <p className="text-base font-medium text-slate-900 mb-4" role="status">Action required.</p>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">No pending approvals.</p>
      ) : (
        <>
          {showAuthorityNudge && (
            <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              Upgrade to let this run automatically.
            </div>
          )}
          <ApprovalCards approvals={items} orgId={orgId} isGrowthOrHigher={isGrowthOrHigher} />
        </>
      )}
    </main>
  )
}
