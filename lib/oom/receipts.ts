/**
 * OUTCOME OWNERSHIP RECEIPTS (OOR) — Protocol-Truthful Receipts
 * 
 * Makes "Owned" outcomes emotionally meaningful ("never check again")
 * while remaining strictly protocol-truthful.
 * 
 * Receipt eligibility derived only from protocol fields:
 * finality, canonical, reliance, authority_stage, execution_event_id,
 * evidence_ledger, liability coverages, covered_executions.
 */

import { createClient } from '@/lib/supabase/server'
import type { OutcomeOwnership } from './outcome-ownership'
import type { ReceiptLevel, ReceiptCopy } from './receipt-copy'

export type { ReceiptLevel, ReceiptCopy } from './receipt-copy'
export { RECEIPT_COPY, getReceiptCopy } from './receipt-copy'

export type GuardianMode = 'normal' | 'degraded' | 'unsafe' | 'halted' | 'frozen'

/**
 * Compute receipt level for an outcome.
 * 
 * Rules:
 * - none: no execution_event_id OR finality < firm OR canonical=false
 * - verified: finality in {firm, irreversible} AND execution_event_id exists AND canonical=true
 * - must_rely: finality=irreversible AND reliance='must_rely' AND reliance_window_expires_at exists AND canonical=true
 * - insured: must_rely + liability covered OR covered_execution exists for the subject/event
 * 
 * Guardian mode restrictions:
 * - degraded/unsafe/halted → max receipt_level=verified (never show insured/must_rely)
 */
export async function computeReceiptLevel(
  outcome: OutcomeOwnership,
  guardianMode: GuardianMode = 'normal'
): Promise<ReceiptLevel> {
  // Guardian restrictions: degraded/unsafe/halted downgrade receipts
  if (guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted' || guardianMode === 'frozen') {
    // Can only show verified at most
    if (
      outcome.finality &&
      (outcome.finality === 'firm' || outcome.finality === 'irreversible') &&
      outcome.last_execution_event_id &&
      outcome.canonical === true
    ) {
      return 'verified'
    }
    return 'none'
  }

  // none: no execution_event_id OR finality < firm OR canonical=false
  if (
    !outcome.last_execution_event_id ||
    !outcome.finality ||
    (outcome.finality !== 'firm' && outcome.finality !== 'irreversible') ||
    outcome.canonical !== true
  ) {
    return 'none'
  }

  // verified: finality in {firm, irreversible} AND execution_event_id exists AND canonical=true
  // (Already checked above, so we have verified at minimum)
  let receiptLevel: ReceiptLevel = 'verified'

  // must_rely: finality=irreversible AND reliance='must_rely' AND reliance_window_expires_at exists AND canonical=true
  if (
    outcome.finality === 'irreversible' &&
    outcome.reliance === 'must_rely' &&
    outcome.reliance_window_expires_at &&
    outcome.canonical === true
  ) {
    receiptLevel = 'must_rely'
    // Note: Insurance check happens in enrichOutcomeWithReceipt where organizationId is available
  }

  return receiptLevel
}

/**
 * Check if outcome has insurance coverage.
 * Checks liability_coverages and covered_executions tables.
 */
async function checkInsuranceCoverage(outcome: OutcomeOwnership): Promise<boolean> {
  if (!outcome.subject_type || !outcome.subject_fingerprint || !outcome.last_execution_event_id) {
    return false
  }

  const supabase = await createClient()

  // Check covered_executions by execution_event_id
  // First, find execution event to get authoritative_state_id or delegation_intent_id
  const { data: executionEvent } = await supabase
    .from('execution_events')
    .select('authoritative_state_id, delegation_intent_id')
    .eq('execution_event_id', outcome.last_execution_event_id)
    .limit(1)
    .maybeSingle()

  if (!executionEvent) {
    return false
  }

  // Check covered_executions by authoritative_state_id
  if ((executionEvent as any).authoritative_state_id) {
    const { data: coveredExecution } = await supabase
      .from('covered_executions')
      .select('id, coverage_id, covered')
      .eq('authoritative_state_id', (executionEvent as any).authoritative_state_id)
      .eq('covered', true)
      .limit(1)
      .maybeSingle()

    if (coveredExecution) {
      return true
    }
  }

  // Check by delegation_intent_id
  if ((executionEvent as any).delegation_intent_id) {
    const { data: coveredExecution } = await supabase
      .from('covered_executions')
      .select('id, coverage_id, covered')
      .eq('delegation_intent_id', (executionEvent as any).delegation_intent_id)
      .eq('covered', true)
      .limit(1)
      .maybeSingle()

    if (coveredExecution) {
      return true
    }
  }

  return false
}

/**
 * Check insurance coverage for outcome (with organization context).
 * Returns coverage details if found.
 */
export async function checkInsuranceCoverageForOutcome(
  outcome: OutcomeOwnership,
  organizationId: string
): Promise<{ coverageId: string; coveredExecutionId: string } | null> {
  if (!outcome.subject_type || !outcome.subject_fingerprint || !outcome.last_execution_event_id) {
    return null
  }

  const supabase = await createClient()

  // Get execution event
  const { data: executionEvent } = await supabase
    .from('execution_events')
    .select('authoritative_state_id, delegation_intent_id')
    .eq('execution_event_id', outcome.last_execution_event_id)
    .eq('organization_id', organizationId)
    .limit(1)
    .maybeSingle()

  if (!executionEvent) {
    return null
  }

  // Check covered_executions by authoritative_state_id
  if ((executionEvent as any).authoritative_state_id) {
    const { data: coveredExecution } = await supabase
      .from('covered_executions')
      .select('id, coverage_id')
      .eq('authoritative_state_id', (executionEvent as any).authoritative_state_id)
      .eq('covered', true)
      .limit(1)
      .maybeSingle()

    if (coveredExecution) {
      return {
        coverageId: (coveredExecution as any).coverage_id,
        coveredExecutionId: (coveredExecution as any).id,
      }
    }
  }

  // Check by delegation_intent_id
  if ((executionEvent as any).delegation_intent_id) {
    const { data: coveredExecution } = await supabase
      .from('covered_executions')
      .select('id, coverage_id')
      .eq('delegation_intent_id', (executionEvent as any).delegation_intent_id)
      .eq('covered', true)
      .limit(1)
      .maybeSingle()

    if (coveredExecution) {
      return {
        coverageId: (coveredExecution as any).coverage_id,
        coveredExecutionId: (coveredExecution as any).id,
      }
    }
  }

  return null
}

/**
 * Resolve proof bundle hash from evidence ledger.
 * Finds evidence_ledger entry for settlement/event reference_id and returns record_hash.
 */
export async function resolveProofBundleHash(
  outcome: OutcomeOwnership,
  organizationId: string
): Promise<string | null> {
  if (!outcome.last_execution_event_id && !outcome.subject_type) {
    return null
  }

  const supabase = await createClient()

  // Try to find evidence ledger entry by execution_event_id
  if (outcome.last_execution_event_id) {
    const { data: ledgerEntry } = await supabase
      .from('evidence_ledger')
      .select('record_hash')
      .eq('organization_id', organizationId)
      .eq('reference_id', outcome.last_execution_event_id)
      .limit(1)
      .maybeSingle()

    if (ledgerEntry) {
      return (ledgerEntry as any).record_hash
    }
  }

  // Try to find by settlement_id if available
  // This would require settlement_id in outcome, which we can add

  return null
}

// getReceiptCopy exported from receipt-copy.ts
