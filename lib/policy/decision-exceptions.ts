/**
 * POLICY BRAIN - Decision Exceptions Memory
 * 
 * PHASE 4: Remembers user corrections to prevent repeating mistakes
 */

import { createClient } from '@/lib/supabase/server'
import type { PolicyCategory, ActionRule } from './user-policy'

export interface DecisionException {
  id: string
  userId: string
  domain: string
  category: PolicyCategory
  overrideAction: ActionRule
  reason?: string
  actionRecordId?: string
  createdAt: Date
}

/**
 * Get exception for domain + category
 */
export async function getDecisionException(
  userId: string,
  domain: string,
  category: PolicyCategory
): Promise<DecisionException | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('decision_exceptions')
    .select('*')
    .eq('user_id', userId)
    .eq('domain', domain)
    .eq('category', category)
    .single()

  if (error || !data) {
    return null
  }

  return mapToDecisionException(data)
}

/**
 * Create exception from user correction
 */
export async function createException(
  userId: string,
  domain: string,
  category: PolicyCategory,
  overrideAction: ActionRule,
  reason?: string,
  actionRecordId?: string
): Promise<DecisionException> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('decision_exceptions')
    .upsert({
      user_id: userId,
      domain,
      category,
      override_action: overrideAction,
      reason: reason || null,
      action_record_id: actionRecordId || null,
    }, {
      onConflict: 'user_id,domain,category',
    })
    .select()
    .single()

  if (error || !data) {
    throw new Error(`Failed to create exception: ${error?.message}`)
  }

  return mapToDecisionException(data)
}

/**
 * Map database row to DecisionException interface
 */
function mapToDecisionException(row: any): DecisionException {
  return {
    id: row.id,
    userId: row.user_id,
    domain: row.domain,
    category: row.category,
    overrideAction: row.override_action,
    reason: row.reason || undefined,
    actionRecordId: row.action_record_id || undefined,
    createdAt: new Date(row.created_at),
  }
}
