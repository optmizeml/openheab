/**
 * INITIATIVE ENGINE - Obligation Detection
 * 
 * PHASE 1: Detects proactive work opportunities from various sources
 */

import { createClient } from '@/lib/supabase/server'
import { getPatternConfidenceBoost } from './pattern-learning'

export type ObligationCandidateType = 
  | 'refund_pending'
  | 'trial_ending'
  | 'invoice_available'
  | 'price_increase'
  | 'account_inactivity'
  | 'ticket_open'
  | 'confirmation_needed'
  | 'response_awaiting'

export type ObligationSource = 
  | 'email'
  | 'account_portal'
  | 'historical_pattern'
  | 'calendar'
  | 'previous_action'

export type TimeSensitivity = 'low' | 'medium' | 'high' | 'urgent'

export interface ObligationCandidate {
  id: string
  userId: string
  type: ObligationCandidateType
  source: ObligationSource
  confidence: number // 0-1
  timeSensitivity: TimeSensitivity
  userImpactScore: number // 0-100
  domain?: string
  description: string
  detectedAt: Date
  actionabilityStatus: 'pending' | 'safe_auto' | 'medium_approval' | 'unsafe_awareness' | 'executed' | 'dismissed'
  executedAt?: Date
  goalId?: string
  metadata: Record<string, any>
}

/**
 * Detect obligation candidates from email sources
 */
export async function detectFromEmails(userId: string): Promise<ObligationCandidate[]> {
  const supabase = await createClient()
  const candidates: ObligationCandidate[] = []

  // Check if user has Gmail connected
  const { data: connectors } = await supabase
    .from('connectors')
    .select('id, domain')
    .eq('user_id', userId)
    .eq('type', 'gmail')
    .eq('status', 'connected')
    .limit(1)
    .single()

  if (!connectors) {
    return [] // No email access
  }

  // Search for receipt/invoice patterns (generalized, no merchant names)
  // This would integrate with email sync service
  // For now, placeholder logic:
  
  // Example: Detect refund pending
  // If email contains "refund" + "processing" or "pending"
  // This would be done via email content analysis
  
  // Example: Detect trial ending
  // If email contains "trial" + "ending" + date within 7 days
  
  // Example: Detect invoice available
  // If email contains "invoice" + "available" + "download"

  return candidates
}

/**
 * Detect obligation candidates from account portals
 */
export async function detectFromAccountPortals(userId: string): Promise<ObligationCandidate[]> {
  const supabase = await createClient()
  const candidates: ObligationCandidate[] = []

  // Get connected domains
  const { data: sessions } = await supabase
    .from('device_sessions')
    .select('domain, last_used_at')
    .eq('user_id', userId)
    .eq('status', 'active')

  if (!sessions || sessions.length === 0) {
    return []
  }

  // For each connected domain, check for:
  // - Billing portals: invoices, subscriptions, refunds
  // - Support portals: open tickets
  // - Account portals: inactivity warnings

  for (const session of sessions) {
    // This would integrate with browser operator to scan portals
    // Placeholder: detect based on domain patterns
    
    // Example: If domain is billing-related, check for invoices
    if (session.domain && isBillingDomain(session.domain)) {
      candidates.push({
        id: `temp-${Date.now()}-${session.domain}`,
        userId,
        type: 'invoice_available',
        source: 'account_portal',
        confidence: 0.6,
        timeSensitivity: 'low',
        userImpactScore: 30,
        domain: session.domain,
        description: `Invoice may be available for ${session.domain}`,
        detectedAt: new Date(),
        actionabilityStatus: 'pending',
        metadata: { sessionId: session.domain },
      })
    }
  }

  return candidates
}

/**
 * Detect obligation candidates from historical patterns
 */
export async function detectFromHistoricalPatterns(userId: string): Promise<ObligationCandidate[]> {
  const supabase = await createClient()
  const candidates: ObligationCandidate[] = []

  // Check for recurring obligations
  const { data: obligations } = await supabase
    .from('obligations')
    .select('*')
    .eq('user_id', userId)
    .not('next_expected_at', 'is', null)
    .lte('next_expected_at', new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()) // Within 7 days

  if (!obligations || obligations.length === 0) {
    return []
  }

  for (const obligation of obligations) {
    // Convert obligation to candidate if approaching
    const nextExpected = new Date(obligation.next_expected_at)
    const daysUntil = Math.ceil((nextExpected.getTime() - Date.now()) / (24 * 60 * 60 * 1000))

    if (daysUntil <= 7 && daysUntil >= 0) {
      candidates.push({
        id: `temp-${Date.now()}-${obligation.id}`,
        userId,
        type: inferCandidateTypeFromObligation(obligation.category),
        source: 'historical_pattern',
        confidence: obligation.confidence,
        timeSensitivity: daysUntil <= 1 ? 'urgent' : daysUntil <= 3 ? 'high' : 'medium',
        userImpactScore: obligation.risk_level === 'high' ? 80 : obligation.risk_level === 'medium' ? 50 : 30,
        domain: obligation.related_domain,
        description: `Recurring: ${obligation.title}`,
        detectedAt: new Date(),
        actionabilityStatus: 'pending',
        metadata: { obligationId: obligation.id },
      })
    }
  }

  return candidates
}

/**
 * Detect obligation candidates from calendar events
 */
export async function detectFromCalendar(userId: string): Promise<ObligationCandidate[]> {
  const supabase = await createClient()
  const candidates: ObligationCandidate[] = []

  // Check if user has calendar connected
  const { data: connectors } = await supabase
    .from('connectors')
    .select('id')
    .eq('user_id', userId)
    .in('type', ['google_calendar', 'outlook_calendar'])
    .eq('status', 'connected')
    .limit(1)
    .single()

  if (!connectors) {
    return []
  }

  // Check for upcoming events that might require action
  // This would integrate with calendar sync
  // Example: "Trial ends" event → trial_ending candidate

  return candidates
}

/**
 * Detect obligation candidates from previous actions
 */
export async function detectFromPreviousActions(userId: string): Promise<ObligationCandidate[]> {
  const supabase = await createClient()
  const candidates: ObligationCandidate[] = []

  // Check for unfinished outcomes that need follow-up
  const { data: unfinished } = await supabase
    .from('unfinished_outcomes')
    .select('*')
    .eq('user_id', userId)
    .is('resolved_at', null)

  if (!unfinished || unfinished.length === 0) {
    return []
  }

  for (const outcome of unfinished) {
    const daysSinceCheck = Math.floor(
      (Date.now() - new Date(outcome.last_checked_at).getTime()) / (24 * 60 * 60 * 1000)
    )

    // Re-check if it's been more than 1 day
    if (daysSinceCheck >= 1) {
      candidates.push({
        id: `temp-${Date.now()}-${outcome.id}`,
        userId,
        type: inferCandidateTypeFromOutcome(outcome.outcome_type),
        source: 'previous_action',
        confidence: 0.7,
        timeSensitivity: outcome.expected_resolution_date ? 
          (new Date(outcome.expected_resolution_date).getTime() - Date.now() < 24 * 60 * 60 * 1000 ? 'urgent' : 'high') :
          'medium',
        userImpactScore: 60,
        domain: outcome.domain,
        description: `Follow-up needed: ${outcome.description}`,
        detectedAt: new Date(),
        actionabilityStatus: 'pending',
        metadata: { unfinishedOutcomeId: outcome.id },
      })
    }
  }

  return candidates
}

/**
 * Run all detection sources and store candidates
 */
export async function detectObligationCandidates(userId: string): Promise<ObligationCandidate[]> {
  const allCandidates: ObligationCandidate[] = []

  // Run all detection sources in parallel
  const [
    emailCandidates,
    portalCandidates,
    historicalCandidates,
    calendarCandidates,
    actionCandidates,
  ] = await Promise.all([
    detectFromEmails(userId),
    detectFromAccountPortals(userId),
    detectFromHistoricalPatterns(userId),
    detectFromCalendar(userId),
    detectFromPreviousActions(userId),
  ])

  allCandidates.push(
    ...emailCandidates,
    ...portalCandidates,
    ...historicalCandidates,
    ...calendarCandidates,
    ...actionCandidates,
  )

  // Deduplicate by domain + type
  const seen = new Set<string>()
  const unique: ObligationCandidate[] = []

  for (const candidate of allCandidates) {
    const key = `${candidate.domain || 'unknown'}-${candidate.type}`
    if (!seen.has(key)) {
      seen.add(key)
      
      // PHASE 5: Boost confidence based on learned patterns
      const patternBoost = await getPatternConfidenceBoost(userId, candidate.type)
      candidate.confidence = Math.min(candidate.confidence + patternBoost, 1.0)
      
      unique.push(candidate)
    }
  }

  // Store candidates in database
  const supabase = await createClient()
  const toInsert = unique.map(c => ({
    user_id: c.userId,
    type: c.type,
    source: c.source,
    confidence: c.confidence,
    time_sensitivity: c.timeSensitivity,
    user_impact_score: c.userImpactScore,
    domain: c.domain,
    description: c.description,
    detected_at: c.detectedAt.toISOString(),
    actionability_status: c.actionabilityStatus,
    metadata: c.metadata,
  }))

  if (toInsert.length > 0) {
    await supabase
      .from('obligation_candidates')
      .insert(toInsert)
  }

  return unique
}

// Helper functions

function isBillingDomain(domain: string): boolean {
  const billingKeywords = ['billing', 'account', 'pay', 'invoice', 'subscription']
  return billingKeywords.some(keyword => domain.toLowerCase().includes(keyword))
}

function inferCandidateTypeFromObligation(category: string): ObligationCandidateType {
  const map: Record<string, ObligationCandidateType> = {
    subscription: 'trial_ending',
    payment: 'invoice_available',
    document: 'invoice_available',
    renewal: 'confirmation_needed',
    service: 'response_awaiting',
  }
  return map[category] || 'confirmation_needed'
}

function inferCandidateTypeFromOutcome(outcomeType: string): ObligationCandidateType {
  const map: Record<string, ObligationCandidateType> = {
    refund_promised: 'refund_pending',
    ticket_open: 'ticket_open',
    pending_confirmation: 'confirmation_needed',
    awaiting_response: 'response_awaiting',
  }
  return map[outcomeType] || 'response_awaiting'
}
