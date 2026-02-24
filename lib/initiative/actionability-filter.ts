/**
 * INITIATIVE ENGINE - Actionability Filter
 * 
 * PHASE 2: Filters candidates based on policy, risk, confidence, reversibility
 */

import { makeDecision, type DecisionContext } from '@/lib/policy/decision-engine'
import { createClient } from '@/lib/supabase/server'
import type { ObligationCandidate, ObligationCandidateType } from './obligation-detection'
import { checkUserExpectationProtection } from './user-expectation-protection'

export type ActionabilityStatus = 
  | 'pending'
  | 'safe_auto'
  | 'medium_approval'
  | 'unsafe_awareness'
  | 'executed'
  | 'dismissed'

export interface ActionabilityResult {
  status: ActionabilityStatus
  reason: string
  canAutoExecute: boolean
  requiresApproval: boolean
  shouldNotify: boolean
}

/**
 * Determine actionability status for a candidate
 */
export async function filterActionability(
  candidate: ObligationCandidate
): Promise<ActionabilityResult> {
  // Infer policy category from candidate type
  const category = inferCategoryFromCandidateType(candidate.type)
  
  // Infer risk level
  const riskLevel = inferRiskLevel(candidate)
  
  // Infer confidence level
  const confidence = inferConfidenceLevel(candidate.confidence)
  
  // Check reversibility (most proactive actions are reversible)
  const reversible = inferReversibility(candidate.type)

  // PHASE 6: Check user expectation protection first
  const protectionCheck = await checkUserExpectationProtection(candidate)
  
  if (!protectionCheck.safe) {
    return {
      status: 'unsafe_awareness',
      reason: protectionCheck.reason,
      canAutoExecute: false,
      requiresApproval: false,
      shouldNotify: true,
    }
  }

  // Use Policy Brain decision engine
  const decisionContext: DecisionContext = {
    userId: candidate.userId,
    category: category as import('@/lib/policy/user-policy').PolicyCategory,
    domain: candidate.domain || 'unknown',
    actionType: candidate.type,
    riskLevel,
    confidence,
    reversible,
    isNewDomain: !candidate.domain || await isNewDomain(candidate.userId, candidate.domain),
  }

  const decision = await makeDecision(decisionContext)

  // Map decision to actionability status
  if (decision.decision === 'auto_execute') {
    return {
      status: 'safe_auto',
      reason: decision.reason,
      canAutoExecute: true,
      requiresApproval: false,
      shouldNotify: false, // Silent execution
    }
  } else if (decision.decision === 'ask_user') {
    return {
      status: 'medium_approval',
      reason: decision.reason,
      canAutoExecute: false,
      requiresApproval: true,
      shouldNotify: true,
    }
  } else {
    return {
      status: 'unsafe_awareness',
      reason: decision.reason,
      canAutoExecute: false,
      requiresApproval: false,
      shouldNotify: true, // Just awareness
    }
  }
}

/**
 * Process all pending candidates and update their actionability status
 */
export async function processPendingCandidates(userId: string): Promise<void> {
  const supabase = await createClient()

  const { data: candidates } = await supabase
    .from('obligation_candidates')
    .select('*')
    .eq('user_id', userId)
    .eq('actionability_status', 'pending')

  if (!candidates || candidates.length === 0) {
    return
  }

  for (const candidate of candidates) {
    const mapped = mapToObligationCandidate(candidate)
    const result = await filterActionability(mapped)

    await supabase
      .from('obligation_candidates')
      .update({
        actionability_status: result.status,
      })
      .eq('id', candidate.id)
  }
}

// Helper functions

function inferCategoryFromCandidateType(type: ObligationCandidateType): string {
  const map: Record<ObligationCandidateType, string> = {
    refund_pending: 'refunds',
    trial_ending: 'subscriptions',
    invoice_available: 'invoices',
    price_increase: 'subscriptions',
    account_inactivity: 'accounts',
    ticket_open: 'communication',
    confirmation_needed: 'communication',
    response_awaiting: 'communication',
  }
  return map[type] || 'communication'
}

function inferRiskLevel(candidate: ObligationCandidate): 'low' | 'medium' | 'high' | 'critical' {
  if (candidate.userImpactScore >= 80) {
    return 'high'
  } else if (candidate.userImpactScore >= 50) {
    return 'medium'
  } else if (candidate.timeSensitivity === 'urgent') {
    return 'high'
  } else {
    return 'low'
  }
}

function inferConfidenceLevel(confidence: number): 'certain' | 'very_likely' | 'needs_review' {
  if (confidence >= 0.8) {
    return 'certain'
  } else if (confidence >= 0.6) {
    return 'very_likely'
  } else {
    return 'needs_review'
  }
}

function inferReversibility(type: ObligationCandidateType): boolean {
  // Most proactive actions are reversible
  const reversible: ObligationCandidateType[] = [
    'refund_pending',
    'trial_ending',
    'invoice_available',
    'confirmation_needed',
  ]
  return reversible.includes(type)
}

async function isNewDomain(userId: string, domain: string): Promise<boolean> {
  const supabase = await createClient()
  
  const { data: existing } = await supabase
    .from('action_records')
    .select('id')
    .eq('user_id', userId)
    .eq('domain', domain)
    .limit(1)
    .single()

  return !existing
}

function mapToObligationCandidate(row: any): ObligationCandidate {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    source: row.source,
    confidence: parseFloat(row.confidence),
    timeSensitivity: row.time_sensitivity,
    userImpactScore: row.user_impact_score,
    domain: row.domain,
    description: row.description,
    detectedAt: new Date(row.detected_at),
    actionabilityStatus: row.actionability_status,
    executedAt: row.executed_at ? new Date(row.executed_at) : undefined,
    goalId: row.goal_id,
    metadata: row.metadata || {},
  }
}
