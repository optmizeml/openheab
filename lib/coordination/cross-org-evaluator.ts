/**
 * CODC — Cross-Organization Coordination Evaluator
 * 
 * Evaluates when to delay or proceed based on multi-org coordination signals.
 * Never blocks forever; always provides retry window.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { CoordinationDecision } from './cross-org-types'
import { computeSubjectHash, computeOrgIdHash } from './subject-hash'
import { computeCompatibilityContract } from '@/lib/compatibility/compute'
import { computeOperationalReputation } from '@/lib/reputation/compute'

const CONFLICT_WINDOW_MS = 5 * 60 * 1000 // 5 minutes
const CONFIRMATION_WINDOW_MS = 24 * 60 * 60 * 1000 // 24 hours
const MIN_CONFIRMATIONS_FOR_ALIGNED = 2
const MIN_CONFIRMATIONS_FOR_SYNCHRONIZED = 5
const MAX_DELAY_MS = 10 * 60 * 1000 // 10 minutes max delay

/**
 * Evaluate cross-org coordination for a subject.
 * Returns decision: delay or proceed.
 */
export async function evaluateCrossOrgCoordination(
  supabase: SupabaseClient,
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string
): Promise<CoordinationDecision> {
  const subjectHash = computeSubjectHash(subjectType, subjectFingerprint)
  const orgIdHash = computeOrgIdHash(organizationId)

  // Load subject coordination state
  const { data: subject } = await supabase
    .from('cross_org_subjects')
    .select('*')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  // Isolated: single org, proceed immediately
  if (!subject || subject.coordination_level === 'isolated' || subject.org_count === 1) {
    return {
      shouldDelayExecution: false,
      safeToProceed: true,
      recommendedWaitMs: 0,
      coordinationReasonCode: 'isolated',
    }
  }

  // Load participants (all, then filter)
  const { data: participants } = await supabase
    .from('cross_org_participants')
    .select('*')
    .eq('subject_hash', subjectHash)

  const otherParticipants = ((participants ?? []) as Array<{
    organization_id_hash: string
    behavior_mode_snapshot: string
    last_confirmation_at: string | null
    last_conflict_at: string | null
    confidence_score: number
  }>).filter((p) => p.organization_id_hash !== orgIdHash)

  // Check for recent conflicts (highest priority check)
  const now = Date.now()
  const recentConflicts = otherParticipants.filter((p) => {
    if (!p.last_conflict_at) return false
    const conflictTime = new Date(p.last_conflict_at).getTime()
    return now - conflictTime < CONFLICT_WINDOW_MS
  })

  if (recentConflicts.length > 0) {
    return {
      shouldDelayExecution: true,
      safeToProceed: false,
      recommendedWaitMs: Math.min(CONFLICT_WINDOW_MS, MAX_DELAY_MS),
      coordinationReasonCode: 'recent_conflict',
    }
  }

  // Check confirmations
  const recentConfirmations = otherParticipants.filter((p) => {
    if (!p.last_confirmation_at) return false
    const confirmTime = new Date(p.last_confirmation_at).getTime()
    return now - confirmTime < CONFIRMATION_WINDOW_MS
  })

  // Get local compatibility contract
  const contract = await computeCompatibilityContract(supabase, organizationId).catch(() => null)
  const localBehaviorMode = contract?.behavior_mode ?? 'observe'

  // Synchronized: delegate mode + >=5 confirmations + mirror_safe
  if (
    subject.coordination_level === 'synchronized' &&
    localBehaviorMode === 'delegate' &&
    recentConfirmations.length >= MIN_CONFIRMATIONS_FOR_SYNCHRONIZED
  ) {
    return {
      shouldDelayExecution: false,
      safeToProceed: true,
      recommendedWaitMs: 0,
      coordinationReasonCode: 'synchronized',
    }
  }

  // Aligned: >=2 confirmations + compatibility >= rely
  if (
    subject.coordination_level === 'aligned' &&
    recentConfirmations.length >= MIN_CONFIRMATIONS_FOR_ALIGNED &&
    (localBehaviorMode === 'rely' || localBehaviorMode === 'delegate')
  ) {
    return {
      shouldDelayExecution: false,
      safeToProceed: true,
      recommendedWaitMs: 0,
      coordinationReasonCode: 'aligned',
    }
  }

  // Observed: >=2 orgs but insufficient confirmations
  if (subject.coordination_level === 'observed') {
    // Check temporal accuracy across participants
    const reputation = await computeOperationalReputation(supabase, organizationId).catch(() => null)
    const temporalOk = reputation?.reliability.temporal_accuracy ?? 0 >= 0.9

    if (recentConfirmations.length > 0 && temporalOk) {
      return {
        shouldDelayExecution: false,
        safeToProceed: true,
        recommendedWaitMs: 0,
        coordinationReasonCode: 'observed_safe',
      }
    }

    // Delay if low confidence or no confirmations
    const avgConfidence = otherParticipants.length > 0
      ? otherParticipants.reduce((sum, p) => sum + p.confidence_score, 0) / otherParticipants.length
      : 0.5

    if (avgConfidence < 0.7 || recentConfirmations.length === 0) {
      return {
        shouldDelayExecution: true,
        safeToProceed: false,
        recommendedWaitMs: Math.min(2 * 60 * 1000, MAX_DELAY_MS), // 2 minutes
        coordinationReasonCode: 'observed_uncertain',
      }
    }
  }

  // Default: proceed with caution
  return {
    shouldDelayExecution: false,
    safeToProceed: true,
    recommendedWaitMs: 0,
    coordinationReasonCode: 'default_proceed',
  }
}
