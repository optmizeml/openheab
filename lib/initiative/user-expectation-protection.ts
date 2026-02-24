/**
 * INITIATIVE ENGINE - User Expectation Protection
 * 
 * PHASE 6: Never act proactively when conditions are unsafe
 */

import { createClient } from '@/lib/supabase/server'
import type { ObligationCandidate } from './obligation-detection'

export interface ProtectionCheckResult {
  safe: boolean
  reason: string
  shouldNotify: boolean
  notificationMessage?: string
}

/**
 * Check if a candidate is safe for proactive action
 */
export async function checkUserExpectationProtection(
  candidate: ObligationCandidate
): Promise<ProtectionCheckResult> {
  // Never act proactively when:
  // 1. New category (user hasn't seen this type before)
  // 2. Large amount (if applicable)
  // 3. Policy requires asking
  // 4. High uncertainty (low confidence)

  // Check 1: New category
  const isNewCategory = await isNewCategoryForUser(candidate.userId, candidate.type)
  if (isNewCategory) {
    return {
      safe: false,
      reason: 'New category - user has not seen this type before',
      shouldNotify: true,
      notificationMessage: `I noticed something you may want to review: ${candidate.description}`,
    }
  }

  // Check 2: Large amount (if applicable)
  const hasLargeAmount = await checkForLargeAmount(candidate)
  if (hasLargeAmount) {
    return {
      safe: false,
      reason: 'Large amount involved',
      shouldNotify: true,
      notificationMessage: `I noticed a significant change that may need your attention: ${candidate.description}`,
    }
  }

  // Check 3: Policy requires asking (already handled in actionability filter, but double-check)
  if (candidate.actionabilityStatus === 'medium_approval' || candidate.actionabilityStatus === 'unsafe_awareness') {
    return {
      safe: false,
      reason: 'Policy requires user approval',
      shouldNotify: true,
      notificationMessage: `I noticed something you may want to review: ${candidate.description}`,
    }
  }

  // Check 4: High uncertainty
  if (candidate.confidence < 0.5) {
    return {
      safe: false,
      reason: 'Low confidence - high uncertainty',
      shouldNotify: true,
      notificationMessage: `I noticed something that may need your attention: ${candidate.description}`,
    }
  }

  // All checks passed
  return {
    safe: true,
    reason: 'All protection checks passed',
    shouldNotify: false,
  }
}

/**
 * Check if this is a new category for the user
 */
async function isNewCategoryForUser(userId: string, candidateType: string): Promise<boolean> {
  const supabase = await createClient()

  // Check if user has seen this candidate type before
  const { data } = await supabase
    .from('obligation_candidates')
    .select('id')
    .eq('user_id', userId)
    .eq('type', candidateType)
    .limit(1)
    .single()

  return !data
}

/**
 * Check if candidate involves a large amount
 */
async function checkForLargeAmount(candidate: ObligationCandidate): Promise<boolean> {
  // Extract amount from metadata if present
  const amount = candidate.metadata?.amount as number | undefined

  if (!amount) {
    return false // No amount information
  }

  // Consider amounts > $100 as "large"
  const LARGE_AMOUNT_THRESHOLD = 100

  return amount > LARGE_AMOUNT_THRESHOLD
}

/**
 * Apply protection to a candidate and update its status if needed
 */
export async function applyProtection(
  candidate: ObligationCandidate
): Promise<{ protected: boolean; notificationMessage?: string }> {
  const check = await checkUserExpectationProtection(candidate)

  if (!check.safe) {
    const supabase = await createClient()

    // Update candidate status to require awareness/approval
    await supabase
      .from('obligation_candidates')
      .update({
        actionability_status: 'unsafe_awareness',
      })
      .eq('id', candidate.id)

    return {
      protected: true,
      notificationMessage: check.notificationMessage,
    }
  }

  return { protected: false }
}
