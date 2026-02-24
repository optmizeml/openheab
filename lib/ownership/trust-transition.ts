/**
 * PERMANENT OWNERSHIP LAYER - Trust Transition
 * 
 * PHASE 5: Shift default from "review before" to "handle unless review" after 3 successful outcomes
 */

import { createClient } from '@/lib/supabase/server'

export type TrustLevel = 'review_before' | 'handle_unless_review' | 'fully_autonomous'

/**
 * Get user's trust level
 */
export async function getUserTrustLevel(userId: string): Promise<TrustLevel> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('user_trust_levels')
    .select('trust_level')
    .eq('user_id', userId)
    .single()

  return (data?.trust_level as TrustLevel) || 'review_before'
}

/**
 * Record successful autonomous outcome
 */
export async function recordAutonomousOutcome(userId: string): Promise<void> {
  const supabase = await createClient()

  // Get or create trust level record
  const { data: existing } = await supabase
    .from('user_trust_levels')
    .select('*')
    .eq('user_id', userId)
    .single()

  const newCount = (existing?.autonomous_outcomes_count || 0) + 1
  let newTrustLevel: TrustLevel = existing?.trust_level || 'review_before'

  // Transition trust level after 3 successful outcomes
  if (newCount >= 3 && newTrustLevel === 'review_before') {
    newTrustLevel = 'handle_unless_review'
  } else if (newCount >= 10 && newTrustLevel === 'handle_unless_review') {
    newTrustLevel = 'fully_autonomous'
  }

  if (existing) {
    await supabase
      .from('user_trust_levels')
      .update({
        autonomous_outcomes_count: newCount,
        trust_level: newTrustLevel,
        last_trust_update_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
  } else {
    await supabase
      .from('user_trust_levels')
      .insert({
        user_id: userId,
        autonomous_outcomes_count: newCount,
        trust_level: newTrustLevel,
        last_trust_update_at: new Date().toISOString(),
      })
  }
}

/**
 * Check if user should review before action
 */
export async function shouldReviewBeforeAction(userId: string): Promise<boolean> {
  const trustLevel = await getUserTrustLevel(userId)
  return trustLevel === 'review_before'
}
