/**
 * POLICY BRAIN - User Policy Model
 * 
 * PHASE 1: User-defined decision rules
 */

import { createClient } from '@/lib/supabase/server'

export type PolicyCategory = 'subscriptions' | 'refunds' | 'invoices' | 'payments' | 'accounts' | 'communication'
export type ActionRule = 'auto' | 'ask' | 'never'
export type ConfidenceThreshold = 'certain' | 'very_likely' | 'needs_review'
export type EscalationPreference = 'retry' | 'notify' | 'stop'

export interface UserPolicy {
  id: string
  userId: string
  category: PolicyCategory
  actionRule: ActionRule
  maxAmount?: number
  confidenceThreshold: ConfidenceThreshold
  timeBufferDays: number
  escalationPreference: EscalationPreference
  createdAt: Date
  updatedAt: Date
}

/**
 * Get default policy for a category
 */
export function getDefaultPolicy(category: PolicyCategory): Omit<UserPolicy, 'id' | 'userId' | 'createdAt' | 'updatedAt'> {
  // Default: low risk → auto, medium/high → ask
  const defaults: Record<PolicyCategory, Omit<UserPolicy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = {
    subscriptions: {
      category: 'subscriptions',
      actionRule: 'ask', // Subscriptions are medium risk
      maxAmount: undefined,
      confidenceThreshold: 'very_likely',
      timeBufferDays: 0,
      escalationPreference: 'notify',
    },
    refunds: {
      category: 'refunds',
      actionRule: 'ask', // Refunds are medium risk
      maxAmount: undefined,
      confidenceThreshold: 'very_likely',
      timeBufferDays: 0,
      escalationPreference: 'notify',
    },
    invoices: {
      category: 'invoices',
      actionRule: 'auto', // Downloading invoices is low risk
      maxAmount: undefined,
      confidenceThreshold: 'very_likely',
      timeBufferDays: 0,
      escalationPreference: 'retry',
    },
    payments: {
      category: 'payments',
      actionRule: 'ask', // Payments are high risk
      maxAmount: undefined,
      confidenceThreshold: 'certain',
      timeBufferDays: 0,
      escalationPreference: 'stop',
    },
    accounts: {
      category: 'accounts',
      actionRule: 'ask', // Account changes are medium risk
      maxAmount: undefined,
      confidenceThreshold: 'very_likely',
      timeBufferDays: 0,
      escalationPreference: 'notify',
    },
    communication: {
      category: 'communication',
      actionRule: 'ask', // Communication is medium risk
      maxAmount: undefined,
      confidenceThreshold: 'very_likely',
      timeBufferDays: 0,
      escalationPreference: 'notify',
    },
  }

  return defaults[category]
}

/**
 * Get user policy for a category (or default if not set)
 */
export async function getUserPolicy(
  userId: string,
  category: PolicyCategory
): Promise<UserPolicy> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('user_policies')
    .select('*')
    .eq('user_id', userId)
    .eq('category', category)
    .single()

  if (error || !data) {
    // Return default policy
    const defaultPolicy = getDefaultPolicy(category)
    return {
      id: '',
      userId,
      ...defaultPolicy,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
  }

  return mapToUserPolicy(data)
}

/**
 * Get all user policies
 */
export async function getAllUserPolicies(userId: string): Promise<UserPolicy[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('user_policies')
    .select('*')
    .eq('user_id', userId)

  if (error || !data) {
    return []
  }

  return data.map(mapToUserPolicy)
}

/**
 * Create or update user policy
 */
export async function upsertUserPolicy(
  userId: string,
  policy: Omit<UserPolicy, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<UserPolicy> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('user_policies')
    .upsert({
      user_id: userId,
      category: policy.category,
      action_rule: policy.actionRule,
      max_amount: policy.maxAmount || null,
      confidence_threshold: policy.confidenceThreshold,
      time_buffer_days: policy.timeBufferDays,
      escalation_preference: policy.escalationPreference,
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id,category',
    })
    .select()
    .single()

  if (error || !data) {
    throw new Error(`Failed to upsert policy: ${error?.message}`)
  }

  return mapToUserPolicy(data)
}

/**
 * Map database row to UserPolicy interface
 */
function mapToUserPolicy(row: any): UserPolicy {
  return {
    id: row.id,
    userId: row.user_id,
    category: row.category,
    actionRule: row.action_rule,
    maxAmount: row.max_amount ? parseFloat(row.max_amount) : undefined,
    confidenceThreshold: row.confidence_threshold,
    timeBufferDays: row.time_buffer_days,
    escalationPreference: row.escalation_preference,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
