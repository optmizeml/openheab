/**
 * ECONOMIC CONTROL ENGINE - Authority Rules
 * 
 * PHASE 5: Economic authority permission layer
 */

import { createClient } from '@/lib/supabase/server'

export type EconomicAuthority = 'observe_only' | 'recommend' | 'gradual_auto' | 'full_control'

/**
 * Check economic authority for organization
 */
export async function checkEconomicAuthority(organizationId: string): Promise<EconomicAuthority> {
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
    return 'observe_only' // Default if no admin found
  }

  const userId = members.user_id

  // Get user policy for economic authority
  const { data: policy } = await supabase
    .from('user_policies')
    .select('economic_authority')
    .eq('user_id', userId)
    .limit(1)
    .single()

  if (policy?.economic_authority) {
    return policy.economic_authority as EconomicAuthority
  }

  // Default: recommend
  return 'recommend'
}

/**
 * Set economic authority for organization
 */
export async function setEconomicAuthority(
  organizationId: string,
  authority: EconomicAuthority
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

  // Upsert policy (use a default category)
  await supabase
    .from('user_policies')
    .upsert({
      user_id: userId,
      category: 'subscriptions', // Default category
      economic_authority: authority,
      action_rule: 'auto',
      confidence_threshold: 0.7,
    }, {
      onConflict: 'user_id,category',
    })
}
