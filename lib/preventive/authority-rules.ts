/**
 * PREVENTIVE OPERATIONS BRAIN - Authority Rules
 * 
 * PHASE 4: Integrate preventive authority with Policy Brain
 */

import { createClient } from '@/lib/supabase/server'
import type { PredictedEventCategory } from './predicted-event'

export type PreventiveAuthority = 'never_intervene' | 'ask_first' | 'safe_interventions_auto' | 'full_prevention_auto'

/**
 * Check preventive authority for a category
 */
export async function checkPreventiveAuthority(
  organizationId: string,
  category: PredictedEventCategory
): Promise<PreventiveAuthority> {
  const supabase = await createClient()

  // Get org owner/admin user IDs
  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .in('role', ['owner', 'admin'])
    .limit(1)
    .single()

  if (!members) {
    return 'ask_first' // Default if no admin found
  }

  const userId = members.user_id

  // Map category to policy category
  const policyCategory = mapCategoryToPolicyCategory(category)

  // Get user policy
  const { data: policy } = await supabase
    .from('user_policies')
    .select('preventive_authority')
    .eq('user_id', userId)
    .eq('category', policyCategory)
    .single()

  if (policy?.preventive_authority) {
    return policy.preventive_authority as PreventiveAuthority
  }

  // Default: ask_first
  return 'ask_first'
}

/**
 * Set preventive authority for a category
 */
export async function setPreventiveAuthority(
  organizationId: string,
  category: PredictedEventCategory,
  authority: PreventiveAuthority
): Promise<void> {
  const supabase = await createClient()

  // Get org owner/admin user IDs
  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .in('role', ['owner', 'admin'])
    .limit(1)
    .single()

  if (!members) {
    throw new Error('No org admin found')
  }

  const userId = members.user_id
  const policyCategory = mapCategoryToPolicyCategory(category)

  // Upsert policy
  await supabase
    .from('user_policies')
    .upsert({
      user_id: userId,
      category: policyCategory,
      preventive_authority: authority,
      action_rule: 'auto', // Default action rule
      confidence_threshold: 0.7,
    }, {
      onConflict: 'user_id,category',
    })
}

function mapCategoryToPolicyCategory(category: PredictedEventCategory): string {
  const map: Record<PredictedEventCategory, string> = {
    billing: 'invoices',
    renewal: 'subscriptions',
    invoice: 'invoices',
    access: 'accounts',
    vendor: 'subscriptions',
    compliance: 'communication',
    account: 'accounts',
  }
  return map[category]
}
