/**
 * PHASE 3: Natural Referral Triggers
 * 
 * When user experiences:
 * - first prevented charge
 * - first recovery
 * - 3 successful protections
 * 
 * Show: "Want this watching your other accounts?"
 * NOT: "Invite friends"
 */

import { createClient } from '@/lib/supabase/server'

export type TriggerType = 'first_prevented' | 'first_recovery' | 'three_successful'

export interface ReferralTrigger {
  type: TriggerType
  message: string
  cta: string
}

/**
 * Check if user should see referral trigger
 */
export async function shouldShowReferralTrigger(userId: string): Promise<ReferralTrigger | null> {
  const supabase = await createClient()
  
  // Get user's successful protections
  const { data: runs } = await supabase
    .from('execution_runs')
    .select('id, metadata, created_at')
    .eq('user_id', userId)
    .eq('status', 'completed')
    .order('created_at', { ascending: true })
  
  if (!runs || runs.length === 0) {
    return null
  }
  
  // Check for first prevented charge
  const firstPrevented = runs.find(r => {
    const meta = (r.metadata || {}) as Record<string, unknown>
    return meta.terminal === 'COMPLETE_WITH_PROOF' &&
           Number(meta.proof_anchor_count ?? 0) > 0
  })
  
  if (firstPrevented && runs.length === 1) {
    return {
      type: 'first_prevented',
      message: 'Want this watching your other accounts?',
      cta: 'Add more accounts',
    }
  }
  
  // Check for first recovery (refund-related)
  const firstRecovery = runs.find(r => {
    const meta = (r.metadata || {}) as Record<string, unknown>
    return meta.terminal === 'COMPLETE_WITH_PROOF' &&
           (r as any).goals?.intent_text?.toLowerCase().includes('refund')
  })
  
  if (firstRecovery && runs.filter(r => {
    const meta = (r.metadata || {}) as Record<string, unknown>
    return meta.terminal === 'COMPLETE_WITH_PROOF'
  }).length === 1) {
    return {
      type: 'first_recovery',
      message: 'Want this watching your other accounts?',
      cta: 'Add more accounts',
    }
  }
  
  // Check for 3 successful protections
  const successfulRuns = runs.filter(r => {
    const meta = (r.metadata || {}) as Record<string, unknown>
    return meta.terminal === 'COMPLETE_WITH_PROOF'
  })
  
  if (successfulRuns.length === 3) {
    return {
      type: 'three_successful',
      message: 'Want this watching your other accounts?',
      cta: 'Add more accounts',
    }
  }
  
  return null
}
