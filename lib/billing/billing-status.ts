/**
 * ExecutionOS v2.1 — Billing status derivation (deterministic from canonical events).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { deriveBillingSubjectHash } from './subject-hash'

export type BillingStatus =
  | 'paid_and_provisioned'
  | 'paid_pending_provision'
  | 'failed_access_active'
  | 'canceled_access_revoked'
  | 'inconsistent'

/**
 * Derive billing_status deterministically from canonical events.
 */
export async function deriveBillingStatus(
  supabase: SupabaseClient,
  subscriptionId: string
): Promise<BillingStatus | null> {
  const subjectHash = deriveBillingSubjectHash(subscriptionId)

  // Get recent events for this subject
  const { data: events } = await supabase
    .from('causal_events')
    .select('execution_event_id, event_type, finalized_at')
    .eq('subject_hash', subjectHash)
    .eq('canonical', true)
    .order('finalized_at', { ascending: false })
    .limit(20)

  if (!events || events.length === 0) return null

  const eventTypes = new Set(events.map((e) => e.event_type).filter(Boolean) as string[])

  const hasInvoicePaid = eventTypes.has('invoice_paid')
  const hasInvoiceFailed = eventTypes.has('invoice_failed')
  const hasSubscriptionActivated = eventTypes.has('subscription_activated')
  const hasSubscriptionCanceled = eventTypes.has('subscription_canceled')
  const hasAccessGranted = eventTypes.has('access_granted')
  const hasAccessRevoked = eventTypes.has('access_revoked')

  // paid_and_provisioned: invoice_paid → subscription_activated → access_granted
  if (hasInvoicePaid && hasSubscriptionActivated && hasAccessGranted && !hasAccessRevoked) {
    return 'paid_and_provisioned'
  }

  // paid_pending_provision: invoice_paid but missing subscription_activated or access_granted
  if (hasInvoicePaid && (!hasSubscriptionActivated || !hasAccessGranted)) {
    return 'paid_pending_provision'
  }

  // failed_access_active: invoice_failed but access_granted still present
  if (hasInvoiceFailed && hasAccessGranted && !hasAccessRevoked) {
    return 'failed_access_active'
  }

  // canceled_access_revoked: subscription_canceled → access_revoked
  if (hasSubscriptionCanceled && hasAccessRevoked) {
    return 'canceled_access_revoked'
  }

  // inconsistent: any other combination
  return 'inconsistent'
}
