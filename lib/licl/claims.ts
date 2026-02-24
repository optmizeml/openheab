/**
 * LICL — Claim triggering. When authoritative state later contradicts a covered execution, auto-create claim.
 */

import { createClient } from '@/lib/supabase/server'
import { updateRiskPoolMetrics } from './risk-pool'

const CONTRADICTING_STATES = ['invalid', 'revoked']

/**
 * When authoritative state is updated to a contradicting state, find covered executions for this subject
 * and create liability_claims (trigger_type: contradiction).
 */
export async function checkContradictionAndCreateClaims(
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string,
  newState: string
): Promise<void> {
  if (!CONTRADICTING_STATES.includes(newState)) return

  const supabase = await createClient()
  const { data: intents } = await supabase
    .from('delegation_intents')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('subject_type', subjectType)
    .eq('subject_fingerprint', subjectFingerprint)
    .eq('status', 'completed')

  if (!intents?.length) return

  const intentIds = (intents as any[]).map((i) => i.id)
  const { data: covered } = await supabase
    .from('covered_executions')
    .select('id')
    .in('delegation_intent_id', intentIds)
    .eq('covered', true)

  for (const c of covered ?? []) {
    const { data: claimRow } = await supabase.from('liability_claims').insert({
      covered_execution_id: (c as any).id,
      trigger_type: 'contradiction',
      claim_status: 'open',
      payout_amount: 0,
    }).select('id').single()
    if (claimRow) {
      try {
        const { appendEvidenceLedgerEntry } = await import('@/lib/rrl/evidence-ledger')
        await appendEvidenceLedgerEntry({
          organizationId,
          recordType: 'claim',
          referenceId: (claimRow as any).id,
          payload: { trigger_type: 'contradiction', covered_execution_id: (c as any).id },
        })
      } catch (e) {
        console.warn('[RRL] evidence ledger claim append failed', e)
      }
    }
  }

  if (covered?.length) {
    await updateRiskPoolMetrics(organizationId, { newContradiction: true })
  }
}
