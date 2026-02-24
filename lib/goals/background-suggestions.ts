/**
 * ExecutionOS v3.4 — Background goal suggestions. Stripe connected but no billing goal → suggest billing_access (approval only).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { createApprovalRequest } from '@/lib/operator/approvals'

const SUGGEST_SUBJECT = 'suggest:billing_access'

/**
 * If org has Stripe connected and no active billing_access goal, create one pending approval
 * "Allow Operator to maintain billing alignment?" (de-duped by org + subject_hash).
 */
export async function suggestBillingGoalIfNeeded(
  supabase: SupabaseClient,
  orgId: string
): Promise<{ created: boolean }> {
  const { data: stripeConn } = await supabase
    .from('org_connections')
    .select('id')
    .eq('organization_id', orgId)
    .eq('system_name', 'stripe')
    .eq('status', 'active')
    .limit(1)
    .maybeSingle()

  if (!stripeConn) return { created: false }

  const { data: billingGoal } = await supabase
    .from('operator_goals')
    .select('id')
    .eq('organization_id', orgId)
    .eq('goal_type', 'billing_access')
    .eq('active', true)
    .limit(1)
    .maybeSingle()

  if (billingGoal) return { created: false }

  const subjectHash = computeSubjectHash('goal', SUGGEST_SUBJECT)
  const { created } = await createApprovalRequest(supabase, {
    organization_id: orgId,
    intent_id: null,
    subject_type: 'goal',
    subject_fingerprint: SUGGEST_SUBJECT,
    subject_hash: subjectHash,
    approval_type: 'confirm_once',
    requested_action_family: 'suggest_billing_goal',
    reason_code: 'suggest_billing_goal',
    reason_statement: 'Allow Operator to maintain billing alignment?',
    explanation: { goal_type: 'billing_access', what: 'Billing is connected but no billing goal is active.', responsibility: 'User' },
  })
  return { created }
}
