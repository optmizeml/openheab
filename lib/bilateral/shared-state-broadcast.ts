/**
 * BILATERAL TRUST NETWORK — SECTION 3: Shared state broadcast
 * When authoritative state changes: identify linked counterparties, check acceptance, emit bilateral_confirmation.
 */

import { createClient } from '@/lib/supabase/server'
import { getLinksForOrganization, addSharedSubject } from './counterparty-links'
import { acceptsVerifiedState } from './acceptance-policies'
import type { SubjectType } from './types'

export async function broadcastStateToCounterparties(
  organizationId: string,
  authoritativeStateId: string,
  subjectType: SubjectType,
  subjectFingerprint: string,
  state: string,
  confidence: number,
  impliedAction: string
): Promise<{ confirmations: number; errors: string[] }> {
  const supabase = await createClient()
  const links = await getLinksForOrganization(organizationId)
  let confirmations = 0
  const errors: string[] = []

  for (const link of links) {
    const otherOrgId = link.orgAId === organizationId ? link.orgBId : link.orgAId
    const accepted = await acceptsVerifiedState(otherOrgId, subjectType, confidence, impliedAction)
    if (!accepted) continue

    try {
      await supabase.from('bilateral_confirmations').insert({
        authoritative_state_id: authoritativeStateId,
        counterparty_link_id: link.id,
        org_a_action: link.orgAId === organizationId ? impliedAction : null,
        org_b_action: link.orgBId === organizationId ? impliedAction : null,
        confirmed_at: new Date().toISOString(),
      })
      confirmations++

      await addSharedSubject(link.id, subjectType, subjectFingerprint, authoritativeStateId)

      await recordNetworkAcceptanceEvent(subjectType, 1, 0, 1)
    } catch (e) {
      errors.push((e as Error).message)
    }
  }

  return { confirmations, errors }
}

async function recordNetworkAcceptanceEvent(
  subjectType: string,
  preventedManualReviews: number,
  preventedDisputes: number,
  automatedTransactions: number
): Promise<void> {
  const supabase = await createClient()
  await supabase.from('network_acceptance_events').insert({
    subject_type: subjectType,
    prevented_manual_reviews: preventedManualReviews,
    prevented_disputes: preventedDisputes,
    automated_transactions: automatedTransactions,
  })
}
