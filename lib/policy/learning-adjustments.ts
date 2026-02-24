/**
 * POLICY BRAIN - Learning Adjustments
 * 
 * PHASE 3: Suggests policy updates after repeated approvals
 */

import { createClient } from '@/lib/supabase/server'
import { getUserPolicy, upsertUserPolicy } from './user-policy'
import type { PolicyCategory } from './user-policy'

/**
 * Record approval for learning
 */
export async function recordApproval(
  userId: string,
  category: PolicyCategory,
  actionType: string
): Promise<void> {
  const supabase = await createClient()

  // Get or create learning record
  const { data: existing } = await supabase
    .from('policy_learning')
    .select('*')
    .eq('user_id', userId)
    .eq('category', category)
    .eq('action_type', actionType)
    .single()

  if (existing) {
    // Update existing
    await supabase
      .from('policy_learning')
      .update({
        approved_count: existing.approved_count + 1,
        total_asked_count: existing.total_asked_count + 1,
        last_approved_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
  } else {
    // Create new
    await supabase
      .from('policy_learning')
      .insert({
        user_id: userId,
        category,
        action_type: actionType,
        approved_count: 1,
        total_asked_count: 1,
        last_approved_at: new Date().toISOString(),
      })
  }
}

/**
 * Record denial for learning
 */
export async function recordDenial(
  userId: string,
  category: PolicyCategory,
  actionType: string
): Promise<void> {
  const supabase = await createClient()

  // Get or create learning record
  const { data: existing } = await supabase
    .from('policy_learning')
    .select('*')
    .eq('user_id', userId)
    .eq('category', category)
    .eq('action_type', actionType)
    .single()

  if (existing) {
    // Update existing
    await supabase
      .from('policy_learning')
      .update({
        total_asked_count: existing.total_asked_count + 1,
      })
      .eq('id', existing.id)
  } else {
    // Create new
    await supabase
      .from('policy_learning')
      .insert({
        user_id: userId,
        category,
        action_type: actionType,
        approved_count: 0,
        total_asked_count: 1,
      })
  }
}

/**
 * Check if policy suggestion should be shown
 * PHASE 3: If user approves same category 3 times → suggest auto
 */
export async function shouldSuggestPolicyUpdate(
  userId: string,
  category: PolicyCategory
): Promise<{ shouldSuggest: boolean; suggestion?: { actionRule: 'auto' | 'never' } }> {
  const supabase = await createClient()

  const { data: learning } = await supabase
    .from('policy_learning')
    .select('*')
    .eq('user_id', userId)
    .eq('category', category)

  if (!learning || learning.length === 0) {
    return { shouldSuggest: false }
  }

  // Check if already suggested/accepted
  const hasUnshownSuggestion = learning.some(
    (l) => l.approved_count >= 3 && !l.suggestion_shown_at
  )

  if (!hasUnshownSuggestion) {
    return { shouldSuggest: false }
  }

  // Calculate approval rate
  const totalApproved = learning.reduce((sum, l) => sum + l.approved_count, 0)
  const totalAsked = learning.reduce((sum, l) => sum + l.total_asked_count, 0)

  if (totalAsked === 0) {
    return { shouldSuggest: false }
  }

  const approvalRate = totalApproved / totalAsked

  // If approved 3+ times and approval rate > 80%, suggest auto
  if (totalApproved >= 3 && approvalRate >= 0.8) {
    return {
      shouldSuggest: true,
      suggestion: { actionRule: 'auto' },
    }
  }

  // If denied consistently, suggest never
  if (totalAsked >= 5 && approvalRate < 0.2) {
    return {
      shouldSuggest: true,
      suggestion: { actionRule: 'never' },
    }
  }

  return { shouldSuggest: false }
}

/**
 * Accept policy suggestion
 */
export async function acceptPolicySuggestion(
  userId: string,
  category: PolicyCategory,
  actionRule: 'auto' | 'never'
): Promise<void> {
  const supabase = await createClient()

  // Update policy
  const policy = await getUserPolicy(userId, category)
  await upsertUserPolicy(userId, {
    ...policy,
    actionRule,
  })

  // Mark suggestion as accepted
  await supabase
    .from('policy_learning')
    .update({
      suggestion_accepted_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('category', category)
}

/**
 * Mark suggestion as shown
 */
export async function markSuggestionShown(
  userId: string,
  category: PolicyCategory
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('policy_learning')
    .update({
      suggestion_shown_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('category', category)
    .is('suggestion_shown_at', null)
}
