/**
 * RECIPROCAL MIRROR BENEFIT ENGINE — RMB
 * 
 * Computes neutral operational drag avoided when counterparty repeatedly consumes ExecutionOS proof.
 * Presentation-only. Does not modify OperationalState or proof artifacts.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export interface BenefitSummary {
  orgBFingerprint: string
  windowDays: number
  computedAt: string
  irreversibleEvents: number
  mustRelyEvents: number
  conflictEvents: number
  receiptVerifications: number
  proofPageOpens: number
  proofPublications: number
  counterfactualExecutions: number
  estimatedManualChecksAvoided: number
  estimatedFollowupsAvoided: number
  eligibility: {
    show: boolean
    reason?: string
  }
  copy: {
    line: string
  }
  // APN fields
  finalizedCount: number
  mustRelyCount: number
  irreversibleCount: number
  conflictCount: number
  counterfactualCount: number
  apnEligible: boolean
  apnReasonCode?: string
  apnLine?: string
  apnCopyVersion: number
}

export interface ApnEligibilityResult {
  eligible: boolean
  reasonCode: string
}

export interface ApnContext {
  guardianMode: string
  isCanonical: boolean
  finalityLevel: string
  isConflict: boolean
}

/**
 * Compute counterparty benefit summary.
 * Privacy-safe: uses domain fingerprints only, no PII.
 */
export async function computeCounterpartyBenefit(
  supabase: SupabaseClient,
  params: {
    orgAId: string
    orgBFingerprint: string
    windowDays?: number
  }
): Promise<BenefitSummary> {
  const windowDays = params.windowDays || 30
  const windowStart = new Date()
  windowStart.setDate(windowStart.getDate() - windowDays)

  // Check guardian mode
  let guardianMode = 'normal'
  try {
    const { data: guardianState } = await supabase
      .from('system_protocol_state')
      .select('mode')
      .limit(1)
      .maybeSingle()
    guardianMode = (guardianState?.mode as string) || 'normal'
  } catch {
    // Guardian table might not exist, assume normal
  }

  const isGuardianDegraded =
    guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted'

  // Count encounters (verification page opens, receipt verifications)
  const { data: encounters } = await supabase
    .from('counterparty_encounters')
    .select('encounter_type, encounter_count, irreversible_count')
    .eq('organization_id', params.orgAId)
    .eq('counterparty_fingerprint', params.orgBFingerprint)
    .gte('last_seen_at', windowStart.toISOString())

  let proofPageOpens = 0
  let receiptVerifications = 0
  let irreversibleEvents = 0

  for (const encounter of encounters || []) {
    const e = encounter as any
    if (e.encounter_type === 'verification_page') {
      proofPageOpens += e.encounter_count || 0
    } else if (e.encounter_type === 'receipt_verified') {
      receiptVerifications += e.encounter_count || 0
    }
    irreversibleEvents += e.irreversible_count || 0
  }

  // Count must_rely events (from execution_events linked to this counterparty)
  // We need to infer counterparty from fingerprint - use encounters to find linked execution events
  const { data: encounterEvents } = await supabase
    .from('counterparty_encounters')
    .select('execution_event_id')
    .eq('organization_id', params.orgAId)
    .eq('counterparty_fingerprint', params.orgBFingerprint)
    .gte('last_seen_at', windowStart.toISOString())
    .limit(100)

  const executionEventIds = (encounterEvents || []).map((e: any) => e.execution_event_id).filter(Boolean)

  let mustRelyEvents = 0
  if (executionEventIds.length > 0) {
    const { data: events } = await supabase
      .from('execution_events')
      .select('reliance_level, finality_level, canonical')
      .in('execution_event_id', executionEventIds)
      .eq('reliance_level', 'must_rely')
      .eq('canonical', true)
      .gte('event_timestamp', windowStart.toISOString())

    mustRelyEvents = events?.length || 0
  }

  // Count conflict events (from operational_violations or conflict OperationalState)
  const { data: conflicts } = await supabase
    .from('operational_violations')
    .select('id')
    .eq('organization_id', params.orgAId)
    .or('violation_reason.ilike.%contradiction%,violation_reason.ilike.%conflict%')
    .gte('created_at', windowStart.toISOString())

  const conflictEvents = conflicts?.length || 0

  // Count proof publications (from proof_propagation_engine)
  // Match by fingerprint via adapter account hash or referrer domain
  const { data: publications } = await supabase
    .from('proof_publications')
    .select('id')
    .eq('organization_id', params.orgAId)
    .eq('status', 'sent')
    .gte('created_at', windowStart.toISOString())

  // Filter publications that match fingerprint (would need adapter account mapping)
  // For now, use a conservative estimate based on proof_page_opens
  const proofPublications = Math.min(proofPageOpens, publications?.length || 0)

  // Count counterfactual executions (from reliance_violations or operational_violations)
  const { data: counterfactuals } = await supabase
    .from('operational_violations')
    .select('id')
    .eq('organization_id', params.orgAId)
    .eq('violation_type', 'counterfactual_execution')
    .gte('created_at', windowStart.toISOString())

  const counterfactualExecutions = counterfactuals?.length || 0

  // Count finalized events (firm or irreversible, canonical)
  let finalizedCount = 0
  if (executionEventIds.length > 0) {
    const { data: finalizedEvents } = await supabase
      .from('execution_events')
      .select('finality_level, canonical')
      .in('execution_event_id', executionEventIds)
      .in('finality_level', ['firm', 'irreversible'])
      .eq('canonical', true)
      .gte('event_timestamp', windowStart.toISOString())

    finalizedCount = finalizedEvents?.length || 0
  }

  // Compute estimates (conservative)
  const estimatedManualChecksAvoided = Math.min(
    irreversibleEvents + mustRelyEvents + receiptVerifications,
    proofPageOpens // Can't exceed observed attention
  )

  const estimatedFollowupsAvoided = Math.floor(estimatedManualChecksAvoided * 0.6)

  // Compute APN eligibility and line
  const apnEligibility = computeApnEligibility(
    {
      finalizedCount,
      mustRelyCount: mustRelyEvents,
      irreversibleCount: irreversibleEvents,
      conflictCount: conflictEvents,
      counterfactualCount: counterfactualExecutions,
    },
    guardianMode
  )

  const apnLine = apnEligibility.eligible
    ? computeApnLine({
        windowDays,
        estimatedManualChecksAvoided,
        finalizedCount,
      })
    : null

  // Eligibility rules
  let show = false
  let reason: string | undefined

  if (isGuardianDegraded) {
    reason = 'guardian_degraded'
  } else if (conflictEvents > 0) {
    reason = 'conflicts_present'
  } else if (counterfactualExecutions > 0) {
    reason = 'counterfactual_executions'
  } else if (irreversibleEvents + mustRelyEvents < 3) {
    reason = 'insufficient_signal'
  } else {
    show = true
  }

  // Generate copy line (one neutral line only)
  let copyLine = ''
  if (show) {
    copyLine = `In the last ${windowDays} days, repeated finalized outcomes reduced follow-up verification work by approximately ${estimatedManualChecksAvoided} checks.`
  }

  return {
    orgBFingerprint: params.orgBFingerprint,
    windowDays,
    computedAt: new Date().toISOString(),
    irreversibleEvents,
    mustRelyEvents,
    conflictEvents,
    receiptVerifications,
    proofPageOpens,
    proofPublications,
    counterfactualExecutions,
    estimatedManualChecksAvoided,
    estimatedFollowupsAvoided,
    eligibility: {
      show,
      reason,
    },
    copy: {
      line: copyLine,
    },
    // APN fields
    finalizedCount,
    mustRelyCount: mustRelyEvents,
    irreversibleCount: irreversibleEvents,
    conflictCount: conflictEvents,
    counterfactualCount: counterfactualExecutions,
    apnEligible: apnEligibility.eligible,
    apnReasonCode: apnEligibility.reasonCode,
    apnLine: apnLine || undefined,
    apnCopyVersion: 1,
  }
}

/**
 * Get benefit summary from rollup table or compute live.
 */
export async function getCounterpartyBenefit(
  supabase: SupabaseClient,
  params: {
    orgAId: string
    orgBFingerprint: string
    windowDays?: number
    preferRollup?: boolean
  }
): Promise<BenefitSummary | null> {
  const windowDays = params.windowDays || 30

  // Try rollup first if preferred
  if (params.preferRollup !== false) {
    const { data: rollup } = await supabase
      .from('counterparty_benefit_rollups')
      .select('*')
      .eq('org_a_id', params.orgAId)
      .eq('org_b_fingerprint', params.orgBFingerprint)
      .eq('window_days', windowDays)
      .maybeSingle()

    if (rollup) {
      const r = rollup as any
      // Check guardian mode for eligibility
      let guardianMode = 'normal'
      try {
        const { data: guardianState } = await supabase
          .from('system_protocol_state')
          .select('mode')
          .limit(1)
          .maybeSingle()
        guardianMode = (guardianState?.mode as string) || 'normal'
      } catch {
        // Assume normal
      }

      const isGuardianDegraded =
        guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted'

      let show = false
      let reason: string | undefined

      if (isGuardianDegraded) {
        reason = 'guardian_degraded'
      } else if (r.conflict_events > 0) {
        reason = 'conflicts_present'
      } else if (r.counterfactual_executions > 0) {
        reason = 'counterfactual_executions'
      } else if (r.irreversible_events + r.must_rely_events < 3) {
        reason = 'insufficient_signal'
      } else {
        show = true
      }

      let copyLine = ''
      if (show) {
        copyLine = `In the last ${windowDays} days, repeated finalized outcomes reduced follow-up verification work by approximately ${r.estimated_manual_checks_avoided} checks.`
      }

      return {
        orgBFingerprint: params.orgBFingerprint,
        windowDays,
        computedAt: r.computed_at,
        irreversibleEvents: r.irreversible_events,
        mustRelyEvents: r.must_rely_events,
        conflictEvents: r.conflict_events,
        receiptVerifications: r.receipt_verifications,
        proofPageOpens: r.proof_page_opens,
        proofPublications: r.proof_publications,
        counterfactualExecutions: r.counterfactual_executions,
        estimatedManualChecksAvoided: r.estimated_manual_checks_avoided,
        estimatedFollowupsAvoided: r.estimated_followups_avoided,
        eligibility: {
          show,
          reason,
        },
        copy: {
          line: copyLine,
        },
        // APN fields from rollup
        finalizedCount: r.finalized_count || 0,
        mustRelyCount: r.must_rely_count || 0,
        irreversibleCount: r.irreversible_count || 0,
        conflictCount: r.conflict_count || 0,
        counterfactualCount: r.counterfactual_count || 0,
        apnEligible: r.apn_eligible || false,
        apnReasonCode: r.apn_reason_code || undefined,
        apnLine: r.apn_line || undefined,
        apnCopyVersion: r.apn_copy_version || 1,
      }
    }
  }

  // Fallback to live computation
  return await computeCounterpartyBenefit(supabase, params)
}

/**
 * BANNED WORDS for APN (non-marketing guarantee).
 */
const APN_BANNED_WORDS = [
  'executionos',
  'platform',
  'product',
  'integrate',
  'integration',
  'dashboard',
  'feature',
  'pricing',
  'trial',
  'demo',
  'sign up',
  'signup',
  'book',
  'call',
  'sales',
  'customer',
  'upgrade',
]

/**
 * Compute APN eligibility based on counts and guardian mode.
 */
export function computeApnEligibility(
  counts: {
    finalizedCount: number
    mustRelyCount: number
    irreversibleCount: number
    conflictCount: number
    counterfactualCount: number
  },
  guardianMode: string
): ApnEligibilityResult {
  const isGuardianDegraded =
    guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted'

  if (isGuardianDegraded) {
    return {
      eligible: false,
      reasonCode: 'guardian_not_normal',
    }
  }

  if (counts.conflictCount > 0) {
    return {
      eligible: false,
      reasonCode: 'conflicts_present',
    }
  }

  if (counts.counterfactualCount > 0) {
    return {
      eligible: false,
      reasonCode: 'counterfactual_present',
    }
  }

  // Minimum signal: at least 3 finalized events AND at least 1 must_rely or irreversible
  if (counts.finalizedCount < 3) {
    return {
      eligible: false,
      reasonCode: 'insufficient_signal',
    }
  }

  if (counts.mustRelyCount + counts.irreversibleCount < 1) {
    return {
      eligible: false,
      reasonCode: 'insufficient_signal',
    }
  }

  return {
    eligible: true,
    reasonCode: 'eligible',
  }
}

/**
 * Compute APN line (deterministic, one sentence).
 * Format: "In the last {windowDays} days, repeated finalized outcomes reduced follow-up verification work by approximately {N} checks."
 */
export function computeApnLine(params: {
  windowDays: number
  estimatedManualChecksAvoided: number
  finalizedCount: number
}): string | null {
  // Clamp N to [1, 999] to avoid leaking scale
  const n = Math.max(1, Math.min(999, params.estimatedManualChecksAvoided))

  const line = `In the last ${params.windowDays} days, repeated finalized outcomes reduced follow-up verification work by approximately ${n} checks.`

  // Validate line
  const validation = sanitizeAndValidateApnLine(line)
  if (!validation.ok) {
    // If validation fails, return null (suppress APN)
    return null
  }

  return line
}

/**
 * Sanitize and validate APN line.
 * Ensures no banned words, no PII, single sentence, max length.
 */
export function sanitizeAndValidateApnLine(line: string): { ok: boolean; reason?: string } {
  if (!line || typeof line !== 'string') {
    return { ok: false, reason: 'validation_failed' }
  }

  // Max length check
  if (line.length > 180) {
    return { ok: false, reason: 'validation_failed' }
  }

  // Single sentence check (one period max at end)
  const periods = (line.match(/\./g) || []).length
  if (periods > 1) {
    return { ok: false, reason: 'validation_failed' }
  }

  // Banned words check
  const lowerLine = line.toLowerCase()
  for (const banned of APN_BANNED_WORDS) {
    if (lowerLine.includes(banned)) {
      return { ok: false, reason: 'validation_failed' }
    }
  }

  // PII patterns check (reuse from receipt artifact validation)
  const piiPatterns = [
    /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Credit card
    /\b\d{3}-\d{2}-\d{4}\b/, // SSN
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
    /\$\d+\.?\d*/, // Dollar amounts
    /\£\d+\.?\d*/, // Pound amounts
    /\€\d+\.?\d*/, // Euro amounts
    /\b(invoice|receipt|order|account)\s+#?\d{4,}\b/i, // Invoice/order numbers
    /\b\d{8,}\b/, // Long digit sequences (8+)
  ]

  for (const pattern of piiPatterns) {
    if (pattern.test(line)) {
      return { ok: false, reason: 'validation_failed' }
    }
  }

  return { ok: true }
}

/**
 * Get APN for counterparty (using rollup if available).
 */
export async function getApnForCounterparty(
  supabase: SupabaseClient,
  params: {
    orgId: string
    counterpartyFingerprint: string
    windowDays?: number
  }
): Promise<{
  apnEligible: boolean
  apnLine?: string
  reasonCode?: string
  counts: {
    finalizedCount: number
    mustRelyCount: number
    irreversibleCount: number
    conflictCount: number
    counterfactualCount: number
  }
} | null> {
  const windowDays = params.windowDays || 30

  // Try rollup first
  const { data: rollup } = await supabase
    .from('counterparty_benefit_rollups')
    .select('*')
    .eq('org_a_id', params.orgId)
    .eq('org_b_fingerprint', params.counterpartyFingerprint)
    .eq('window_days', windowDays)
    .maybeSingle()

  if (rollup) {
    const r = rollup as any

    // Check guardian mode
    let guardianMode = 'normal'
    try {
      const { data: guardianState } = await supabase
        .from('system_protocol_state')
        .select('mode')
        .limit(1)
        .maybeSingle()
      guardianMode = (guardianState?.mode as string) || 'normal'
    } catch {
      // Assume normal
    }

    // Recompute eligibility (guardian may have changed)
    const eligibility = computeApnEligibility(
      {
        finalizedCount: r.finalized_count || 0,
        mustRelyCount: r.must_rely_count || 0,
        irreversibleCount: r.irreversible_count || 0,
        conflictCount: r.conflict_count || 0,
        counterfactualCount: r.counterfactual_count || 0,
      },
      guardianMode
    )

    return {
      apnEligible: eligibility.eligible && (r.apn_eligible || false),
      apnLine: eligibility.eligible ? r.apn_line || undefined : undefined,
      reasonCode: eligibility.reasonCode,
      counts: {
        finalizedCount: r.finalized_count || 0,
        mustRelyCount: r.must_rely_count || 0,
        irreversibleCount: r.irreversible_count || 0,
        conflictCount: r.conflict_count || 0,
        counterfactualCount: r.counterfactual_count || 0,
      },
    }
  }

  // Fallback to live computation
  const benefit = await computeCounterpartyBenefit(supabase, {
    orgAId: params.orgId,
    orgBFingerprint: params.counterpartyFingerprint,
    windowDays,
  })

  return {
    apnEligible: benefit.apnEligible,
    apnLine: benefit.apnLine,
    reasonCode: benefit.apnReasonCode,
    counts: {
      finalizedCount: benefit.finalizedCount,
      mustRelyCount: benefit.mustRelyCount,
      irreversibleCount: benefit.irreversibleCount,
      conflictCount: benefit.conflictCount,
      counterfactualCount: benefit.counterfactualCount,
    },
  }
}
