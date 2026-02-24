/**
 * OUTCOME OWNERSHIP MODE (OOM) — Primary User-Facing Experience
 * 
 * ExecutionOS maintains permanent responsibility over outcomes.
 * Users see "Owned Outcomes" (not tasks, not workflows).
 * 
 * Protocol Rule: External interfaces remain OperationalState-only.
 * This is internal UI aggregation backed by protocol truth.
 */

import { createClient } from '@/lib/supabase/server'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'
import type { AuthorityStage } from '@/lib/ddl/behavior-headers'
import type { RelianceLevel } from '@/lib/reliance/reliance-engine'
import {
  computeReceiptLevel,
  resolveProofBundleHash,
  type GuardianMode,
} from './receipts'

export type OutcomeStatus = 'owned' | 'watching' | 'degraded' | 'broken'

export type OutcomeCategory = 'finops' | 'access' | 'compliance' | 'support' | 'vendors' | 'internal'

export type DegradedReasonCode =
  | 'commitment_overdue'
  | 'guarantee_degraded'
  | 'operation_item_unresolved'
  | 'conflict_detected'
  | 'divergence_detected'
  | 'verification_uncertain'
  | 'settlement_pending'
  | 'evidence_insufficient'

export interface OutcomeOwnership {
  outcome_key: string // Stable identifier
  title: string
  category: OutcomeCategory
  status: OutcomeStatus
  subject_type?: string
  subject_fingerprint?: string
  last_execution_event_id?: string
  finality?: SettlementFinality
  reliance?: RelianceLevel
  assumed?: boolean
  canonical?: boolean
  authority_stage?: AuthorityStage
  last_verified_at?: string
  next_reverification_at?: string
  degraded_reason_code?: DegradedReasonCode
  guarantee_id?: string
  commitment_id?: string
  operation_item_id?: string
  // Receipt fields (OOR)
  receipt_level?: 'none' | 'verified' | 'must_rely' | 'insured'
  receipt_uri?: string // Link to verification endpoint
  proof_bundle_hash?: string | null
  reliance_window_expires_at?: string | null
  liability_coverage_id?: string | null
  covered_execution_id?: string | null
}

/**
 * Compute owned outcomes for an organization.
 * Aggregates from guarantees, commitments, operation_items, authoritative_states,
 * settlement_records, derived_states, and protocol_integrity_reports.
 */
export async function computeOwnedOutcomes(
  organizationId: string
): Promise<OutcomeOwnership[]> {
  const supabase = await createClient()
  const outcomes: OutcomeOwnership[] = []

  // Get user IDs in organization
  const { data: orgMembers } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)

  const userIds = orgMembers?.map((m) => m.user_id) || []

  // Get all guarantees for organization (by org_id or user_id)
  let guaranteesQuery = supabase
    .from('guarantees')
    .select('*')
    .in('status', ['active', 'watching', 'degraded', 'broken'])

  if (userIds.length > 0) {
    guaranteesQuery = guaranteesQuery.or(
      `organization_id.eq.${organizationId},user_id.in.(${userIds.join(',')})`
    )
  } else {
    guaranteesQuery = guaranteesQuery.eq('organization_id', organizationId)
  }

  const { data: guarantees } = await guaranteesQuery

  // Get all commitments for organization
  const { data: commitments } = await supabase
    .from('commitments')
    .select('*')
    .eq('organization_id', organizationId)
    .in('status', ['healthy', 'due_soon', 'overdue', 'violated'])

  // Get unresolved operation items
  const { data: operationItems } = await supabase
    .from('operation_items')
    .select('*')
    .eq('organization_id', organizationId)
    .in('status', ['new', 'triaging', 'assigned', 'executing', 'waiting'])

  // Get authoritative states with irreversible finality
  const { data: authoritativeStates } = await supabase
    .from('authoritative_states')
    .select('*')
    .eq('organization_id', organizationId)
    .order('verified_at', { ascending: false })

  // Get settlements
  const { data: settlements } = await supabase
    .from('settlement_records')
    .select('*')
    .or(`org_a_id.eq.${organizationId},org_b_id.eq.${organizationId}`)
    .eq('settlement_status', 'settled')
    .order('settled_at', { ascending: false })

  // Get execution events for canonical proof (include reliance_window_expires_at)
  const { data: executionEvents } = await supabase
    .from('execution_events')
    .select('execution_event_id, subject_type, subject_fingerprint, finality_level, reliance_level, reliance_window_expires_at, authoritative_state_id, delegation_intent_id')
    .eq('organization_id', organizationId)
    .order('event_timestamp', { ascending: false })
    .limit(1000)

  // Get protocol integrity reports (guardian status)
  let integrityReports: unknown = null
  try {
    const res = await supabase
      .from('protocol_integrity_reports')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(10)
    integrityReports = res.data
  } catch {}

  // Check guardian status
  let guardianMode: GuardianMode = 'normal'
  let guardianHalted = false
  try {
    const { data: guardianState } = await supabase
      .from('system_protocol_state')
      .select('mode')
      .limit(1)
      .maybeSingle()
    
    const mode = guardianState?.mode as string
    guardianMode = (mode as GuardianMode) || 'normal'
    guardianHalted = mode === 'frozen' || mode === 'halted' || mode === 'unsafe'
  } catch (e) {
    // Table might not exist in all environments
    guardianMode = 'normal'
    guardianHalted = false
  }

  // Process guarantees as outcomes
  for (const guarantee of guarantees || []) {
    const outcome = await computeOutcomeFromGuarantee(
      guarantee,
      commitments || [],
      operationItems || [],
      settlements || [],
      executionEvents || [],
      guardianHalted
    )
    if (outcome) {
      // Compute receipt level and add receipt fields
      await enrichOutcomeWithReceipt(outcome, organizationId, guardianMode)
      outcomes.push(outcome)
    }
  }

  // Process commitments as outcomes (if not linked to guarantees)
  for (const commitment of commitments || []) {
    if (!commitment.guarantee_linked) {
      const outcome = await computeOutcomeFromCommitment(
        commitment,
        operationItems || [],
        settlements || [],
        executionEvents || [],
        guardianHalted
      )
      if (outcome) {
        await enrichOutcomeWithReceipt(outcome, organizationId, guardianMode)
        outcomes.push(outcome)
      }
    }
  }

  // Process operation items as outcomes (if not linked to guarantees/commitments)
  for (const item of operationItems || []) {
    if (!item.related_guarantee_id) {
      const outcome = await computeOutcomeFromOperationItem(
        item,
        settlements || [],
        executionEvents || [],
        guardianHalted
      )
      if (outcome) {
        await enrichOutcomeWithReceipt(outcome, organizationId, guardianMode)
        outcomes.push(outcome)
      }
    }
  }

  return outcomes
}

/**
 * Enrich outcome with receipt fields (OOR).
 */
async function enrichOutcomeWithReceipt(
  outcome: OutcomeOwnership,
  organizationId: string,
  guardianMode: GuardianMode
): Promise<void> {
  // Compute receipt level
  const receiptLevel = await computeReceiptLevel(outcome, guardianMode)
  outcome.receipt_level = receiptLevel

  // Set receipt URI if execution event exists
  if (outcome.last_execution_event_id) {
    outcome.receipt_uri = `/api/verify/event/${outcome.last_execution_event_id}`
  }

  // Resolve proof bundle hash
  const proofBundleHash = await resolveProofBundleHash(outcome, organizationId)
  outcome.proof_bundle_hash = proofBundleHash

  // Check insurance coverage (only if must_rely or higher)
  if (receiptLevel === 'must_rely') {
    const { checkInsuranceCoverageForOutcome } = await import('./receipts')
    const coverage = await checkInsuranceCoverageForOutcome(outcome, organizationId)
    if (coverage) {
      // Upgrade to insured
      outcome.receipt_level = 'insured'
      outcome.liability_coverage_id = coverage.coverageId
      outcome.covered_execution_id = coverage.coveredExecutionId
    }
  }
}

async function computeOutcomeFromGuarantee(
  guarantee: any,
  commitments: any[],
  operationItems: any[],
  settlements: any[],
  executionEvents: any[],
  guardianHalted: boolean
): Promise<OutcomeOwnership | null> {
  const outcomeKey = `guarantee:${guarantee.id}`

  // Check for broken status
  if (guardianHalted || guarantee.status === 'broken') {
    return {
      outcome_key: outcomeKey,
      title: guarantee.description,
      category: mapGuaranteeTypeToCategory(guarantee.type),
      status: 'broken',
      guarantee_id: guarantee.id,
      degraded_reason_code: guardianHalted ? 'verification_uncertain' : 'guarantee_degraded',
    }
  }

  // Check for degraded status
  if (guarantee.status === 'degraded') {
    return {
      outcome_key: outcomeKey,
      title: guarantee.description,
      category: mapGuaranteeTypeToCategory(guarantee.type),
      status: 'degraded',
      guarantee_id: guarantee.id,
      degraded_reason_code: 'guarantee_degraded',
      last_verified_at: guarantee.last_maintained_at,
      next_reverification_at: guarantee.next_check_at,
    }
  }

  // Check linked commitments
  const linkedCommitments = commitments.filter((c) => c.guarantee_linked === guarantee.id)
  const overdueCommitments = linkedCommitments.filter(
    (c) => c.status === 'overdue' || c.status === 'violated'
  )

  if (overdueCommitments.length > 0) {
    return {
      outcome_key: outcomeKey,
      title: guarantee.description,
      category: mapGuaranteeTypeToCategory(guarantee.type),
      status: 'degraded',
      guarantee_id: guarantee.id,
      degraded_reason_code: 'commitment_overdue',
      commitment_id: overdueCommitments[0].id,
      last_verified_at: guarantee.last_maintained_at,
      next_reverification_at: guarantee.next_check_at,
    }
  }

  // Check linked operation items
  const linkedItems = operationItems.filter((item) => item.related_guarantee_id === guarantee.id)
  if (linkedItems.length > 0) {
    return {
      outcome_key: outcomeKey,
      title: guarantee.description,
      category: mapGuaranteeTypeToCategory(guarantee.type),
      status: 'degraded',
      guarantee_id: guarantee.id,
      degraded_reason_code: 'operation_item_unresolved',
      operation_item_id: linkedItems[0].id,
      last_verified_at: guarantee.last_maintained_at,
      next_reverification_at: guarantee.next_check_at,
    }
  }

  // Check for irreversible settlement or repeated confirmed verifications
  const subjectType = mapGuaranteeTypeToSubjectType(guarantee.type)
  const subjectFingerprint = guarantee.id

  const irreversibleSettlements = settlements.filter(
    (s) =>
      s.subject_type === subjectType &&
      s.subject_fingerprint === subjectFingerprint &&
      s.finality_level === 'irreversible'
  )

  const relatedEvents = executionEvents.filter(
    (e) => e.subject_type === subjectType && e.subject_fingerprint === subjectFingerprint
  )

  const hasIrreversible = irreversibleSettlements.length > 0
  const hasRepeatedConfirmations = relatedEvents.length >= 3 && guarantee.confidence >= 0.8

  if (hasIrreversible || hasRepeatedConfirmations) {
    const latestEvent = relatedEvents[0]
    return {
      outcome_key: outcomeKey,
      title: guarantee.description,
      category: mapGuaranteeTypeToCategory(guarantee.type),
      status: 'owned',
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      last_execution_event_id: latestEvent?.execution_event_id,
      finality: irreversibleSettlements[0]?.finality_level || 'firm',
      reliance: latestEvent?.reliance_level || 'advisory',
      assumed: hasIrreversible,
      canonical: !!latestEvent && (hasIrreversible || latestEvent.finality_level === 'firm'),
      authority_stage: 'advisory',
      last_verified_at: guarantee.last_maintained_at,
      next_reverification_at: guarantee.next_check_at,
      reliance_window_expires_at: latestEvent?.reliance_window_expires_at || null,
      guarantee_id: guarantee.id,
    }
  }

  // Check for watching status
  if (guarantee.status === 'watching' || linkedCommitments.some((c) => c.status === 'due_soon')) {
    return {
      outcome_key: outcomeKey,
      title: guarantee.description,
      category: mapGuaranteeTypeToCategory(guarantee.type),
      status: 'watching',
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      last_execution_event_id: relatedEvents[0]?.execution_event_id,
      finality: 'soft',
      reliance: 'advisory',
      assumed: false,
      canonical: false,
      authority_stage: 'advisory',
      last_verified_at: guarantee.last_maintained_at,
      next_reverification_at: guarantee.next_check_at,
      guarantee_id: guarantee.id,
    }
  }

  // Default: owned if active and no issues
  if (guarantee.status === 'active') {
    return {
      outcome_key: outcomeKey,
      title: guarantee.description,
      category: mapGuaranteeTypeToCategory(guarantee.type),
      status: 'owned',
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      last_execution_event_id: relatedEvents[0]?.execution_event_id,
      finality: 'soft',
      reliance: 'advisory',
      assumed: false,
      canonical: false,
      authority_stage: 'advisory',
      last_verified_at: guarantee.last_maintained_at,
      next_reverification_at: guarantee.next_check_at,
      guarantee_id: guarantee.id,
    }
  }

  return null
}

async function computeOutcomeFromCommitment(
  commitment: any,
  operationItems: any[],
  settlements: any[],
  executionEvents: any[],
  guardianHalted: boolean
): Promise<OutcomeOwnership | null> {
  const outcomeKey = `commitment:${commitment.id}`

  if (guardianHalted) {
    return {
      outcome_key: outcomeKey,
      title: commitment.title,
      category: mapCommitmentCategoryToOutcomeCategory(commitment.category),
      status: 'broken',
      commitment_id: commitment.id,
      degraded_reason_code: 'verification_uncertain',
    }
  }

  if (commitment.status === 'violated' || commitment.status === 'overdue') {
    return {
      outcome_key: outcomeKey,
      title: commitment.title,
      category: mapCommitmentCategoryToOutcomeCategory(commitment.category),
      status: 'degraded',
      commitment_id: commitment.id,
      degraded_reason_code: 'commitment_overdue',
      next_reverification_at: commitment.expected_next_occurrence,
    }
  }

  if (commitment.status === 'due_soon') {
    return {
      outcome_key: outcomeKey,
      title: commitment.title,
      category: mapCommitmentCategoryToOutcomeCategory(commitment.category),
      status: 'watching',
      commitment_id: commitment.id,
      next_reverification_at: commitment.expected_next_occurrence,
    }
  }

  // Check for settlement proof
  const subjectType = 'commitment'
  const subjectFingerprint = commitment.id

  const relatedSettlements = settlements.filter(
    (s) => s.subject_type === subjectType && s.subject_fingerprint === subjectFingerprint
  )

  const relatedEvents = executionEvents.filter(
    (e) => e.subject_type === subjectType && e.subject_fingerprint === subjectFingerprint
  )

  const hasIrreversible = relatedSettlements.some((s) => s.finality_level === 'irreversible')
  const hasRepeatedOccurrences = commitment.occurrence_count >= 3

  if (hasIrreversible || hasRepeatedOccurrences) {
    const latestEvent = relatedEvents[0]
    return {
      outcome_key: outcomeKey,
      title: commitment.title,
      category: mapCommitmentCategoryToOutcomeCategory(commitment.category),
      status: 'owned',
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      last_execution_event_id: latestEvent?.execution_event_id,
      finality: hasIrreversible ? 'irreversible' : 'firm',
      reliance: latestEvent?.reliance_level || 'advisory',
      assumed: hasIrreversible,
      canonical: !!latestEvent && (hasIrreversible || latestEvent.finality_level === 'firm'),
      authority_stage: 'advisory',
      next_reverification_at: commitment.expected_next_occurrence,
      reliance_window_expires_at: latestEvent?.reliance_window_expires_at || null,
      commitment_id: commitment.id,
    }
  }

  return {
    outcome_key: outcomeKey,
    title: commitment.title,
    category: mapCommitmentCategoryToOutcomeCategory(commitment.category),
    status: 'watching',
    commitment_id: commitment.id,
    next_reverification_at: commitment.expected_next_occurrence,
  }
}

async function computeOutcomeFromOperationItem(
  item: any,
  settlements: any[],
  executionEvents: any[],
  guardianHalted: boolean
): Promise<OutcomeOwnership | null> {
  const outcomeKey = `operation_item:${item.id}`

  if (guardianHalted) {
    return {
      outcome_key: outcomeKey,
      title: item.summary,
      category: mapOperationItemCategoryToOutcomeCategory(item.category),
      status: 'broken',
      operation_item_id: item.id,
      degraded_reason_code: 'verification_uncertain',
    }
  }

  // Check for resolution proof
  if (item.resolution_proof_id) {
    const relatedEvents = executionEvents.filter((e) => e.execution_event_id === item.resolution_proof_id)
    if (relatedEvents.length > 0) {
      const event = relatedEvents[0]
      return {
        outcome_key: outcomeKey,
        title: item.summary,
        category: mapOperationItemCategoryToOutcomeCategory(item.category),
        status: 'owned',
        subject_type: 'operation_item',
        subject_fingerprint: item.id,
        last_execution_event_id: event.execution_event_id,
        finality: event.finality_level,
        reliance: event.reliance_level,
        assumed: event.finality_level === 'irreversible',
        canonical: event.finality_level === 'firm' || event.finality_level === 'irreversible',
        authority_stage: 'advisory',
        reliance_window_expires_at: event.reliance_window_expires_at || null,
        operation_item_id: item.id,
      }
    }
  }

  // Unresolved items are degraded
  return {
    outcome_key: outcomeKey,
    title: item.summary,
    category: mapOperationItemCategoryToOutcomeCategory(item.category),
    status: 'degraded',
    operation_item_id: item.id,
    degraded_reason_code: 'operation_item_unresolved',
  }
}

function mapGuaranteeTypeToCategory(type: string): OutcomeCategory {
  const mapping: Record<string, OutcomeCategory> = {
    subscription_protection: 'finops',
    invoice_collection: 'finops',
    refund_follow_up: 'finops',
    price_monitoring: 'finops',
    billing_correction: 'finops',
    account_security: 'access',
    support_ticket_tracking: 'support',
  }
  return mapping[type] || 'internal'
}

function mapGuaranteeTypeToSubjectType(type: string): string {
  return `guarantee:${type}`
}

function mapCommitmentCategoryToOutcomeCategory(category: string): OutcomeCategory {
  const mapping: Record<string, OutcomeCategory> = {
    billing: 'finops',
    support: 'support',
    contract: 'compliance',
    compliance: 'compliance',
    vendor: 'vendors',
    internal: 'internal',
  }
  return mapping[category] || 'internal'
}

function mapOperationItemCategoryToOutcomeCategory(category: string): OutcomeCategory {
  const mapping: Record<string, OutcomeCategory> = {
    billing: 'finops',
    refund: 'finops',
    access: 'access',
    vendor: 'vendors',
    compliance: 'compliance',
    account: 'support',
  }
  return mapping[category] || 'internal'
}
