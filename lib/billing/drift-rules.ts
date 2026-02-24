/**
 * ExecutionOS v2.1 — Billing-specific drift detection rules.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { deriveBillingSubjectHash } from './subject-hash'

const PROVISIONING_LAG_THRESHOLD_MS = 5 * 60 * 1000 // 5 minutes
const FAILED_ACCESS_TIMEOUT_MS = 10 * 60 * 1000 // 10 minutes

/**
 * Check billing-specific drift conditions.
 * Returns drift status override or null if no billing-specific drift.
 */
export async function checkBillingDrift(
  supabase: SupabaseClient,
  subscriptionId: string
): Promise<'lagging' | 'diverged' | null> {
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

  const now = Date.now()
  const eventMap = new Map<string, { event_type: string; finalized_at: string }>()
  for (const ev of events) {
    eventMap.set(ev.execution_event_id, {
      event_type: ev.event_type ?? '',
      finalized_at: ev.finalized_at,
    })
  }

  // Rule 1: invoice_paid exists AND subscription_activated missing > 5 minutes
  const invoicePaid = Array.from(eventMap.values()).find((e) => e.event_type === 'invoice_paid')
  if (invoicePaid) {
    const invoiceTime = new Date(invoicePaid.finalized_at).getTime()
    const subscriptionActivated = Array.from(eventMap.values()).find((e) => e.event_type === 'subscription_activated')
    if (!subscriptionActivated) {
      if (now - invoiceTime > PROVISIONING_LAG_THRESHOLD_MS) {
        return 'lagging'
      }
    } else {
      const activatedTime = new Date(subscriptionActivated.finalized_at).getTime()
      if (activatedTime - invoiceTime > PROVISIONING_LAG_THRESHOLD_MS) {
        return 'lagging'
      }
    }
  }

  // Rule 2: subscription_activated exists AND access_granted missing > 5 minutes
  const subscriptionActivated = Array.from(eventMap.values()).find((e) => e.event_type === 'subscription_activated')
  if (subscriptionActivated) {
    const activatedTime = new Date(subscriptionActivated.finalized_at).getTime()
    const accessGranted = Array.from(eventMap.values()).find((e) => e.event_type === 'access_granted')
    if (!accessGranted) {
      if (now - activatedTime > PROVISIONING_LAG_THRESHOLD_MS) {
        return 'lagging'
      }
    } else {
      const grantedTime = new Date(accessGranted.finalized_at).getTime()
      if (grantedTime - activatedTime > PROVISIONING_LAG_THRESHOLD_MS) {
        return 'lagging'
      }
    }
  }

  // Rule 3: invoice_failed AND access_granted still present after 10 minutes
  const invoiceFailed = Array.from(eventMap.values()).find((e) => e.event_type === 'invoice_failed')
  if (invoiceFailed) {
    const failedTime = new Date(invoiceFailed.finalized_at).getTime()
    const accessGranted = Array.from(eventMap.values()).find((e) => e.event_type === 'access_granted')
    const accessRevoked = Array.from(eventMap.values()).find((e) => e.event_type === 'access_revoked')
    if (accessGranted && !accessRevoked) {
      const grantedTime = new Date(accessGranted.finalized_at).getTime()
      // If access was granted before failure, or if failure happened > 10 min ago and access still active
      if (grantedTime < failedTime || (now - failedTime > FAILED_ACCESS_TIMEOUT_MS)) {
        return 'diverged'
      }
    }
  }

  return null
}
