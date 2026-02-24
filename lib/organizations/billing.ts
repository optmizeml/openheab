/**
 * PHASE 6: Organization Billing
 * 
 * Organization has billingOwnerUserId
 * Subscription moves from user → organization if present
 * Members inherit entitlements from org subscription
 */

import { createClient } from '@/lib/supabase/server'
import { getUserEntitlements, activatePlanEntitlements } from '@/lib/billing/entitlements'

/**
 * Get effective entitlements for a user (personal + organization)
 */
export async function getEffectiveEntitlements(userId: string): Promise<{
  execution: { allowed: boolean; limitValue?: number }
  monitors: { allowed: boolean; limitValue?: number }
  responsibilities: { allowed: boolean; limitValue?: number }
  priorityExecution: { allowed: boolean }
  historyAccess: { allowed: boolean }
}> {
  const supabase = await createClient()
  
  // Get user's personal entitlements
  const personalEntitlements = await getUserEntitlements(userId)
  
  // Get user's organizations with billing
  const { data: memberships } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', userId)
  
  if (!memberships || memberships.length === 0) {
    // No organizations, return personal entitlements
    return {
      execution: {
        allowed: personalEntitlements.find(e => e.feature === 'execution')?.allowed || false,
        limitValue: personalEntitlements.find(e => e.feature === 'execution')?.limitValue,
      },
      monitors: {
        allowed: personalEntitlements.find(e => e.feature === 'monitors')?.allowed || false,
        limitValue: personalEntitlements.find(e => e.feature === 'monitors')?.limitValue,
      },
      responsibilities: {
        allowed: personalEntitlements.find(e => e.feature === 'responsibilities')?.allowed || false,
        limitValue: personalEntitlements.find(e => e.feature === 'responsibilities')?.limitValue,
      },
      priorityExecution: {
        allowed: personalEntitlements.find(e => e.feature === 'priority_execution')?.allowed || false,
      },
      historyAccess: {
        allowed: personalEntitlements.find(e => e.feature === 'history_access')?.allowed || false,
      },
    }
  }
  
  // Get organization subscriptions
  const orgIds = memberships.map(m => m.organization_id)
  const { data: orgSubscriptions } = await supabase
    .from('subscriptions')
    .select('organization_id, plan_id, status')
    .in('organization_id', orgIds)
    .eq('status', 'active')
  
  // If user has org subscription, use org entitlements (typically higher limits)
  if (orgSubscriptions && orgSubscriptions.length > 0) {
    const orgPlanId = orgSubscriptions[0].plan_id
    
    // Get org entitlements (by activating them temporarily to see what they are)
    // In practice, you'd query org entitlements directly
    // For now, return personal + org combined (org takes precedence)
    const orgEntitlements = await getUserEntitlements(userId) // This would need to check org
    
    return {
      execution: {
        allowed: true, // Org subscriptions typically allow execution
        limitValue: orgEntitlements.find(e => e.feature === 'execution')?.limitValue,
      },
      monitors: {
        allowed: true,
        limitValue: orgEntitlements.find(e => e.feature === 'monitors')?.limitValue,
      },
      responsibilities: {
        allowed: true,
        limitValue: orgEntitlements.find(e => e.feature === 'responsibilities')?.limitValue,
      },
      priorityExecution: {
        allowed: orgEntitlements.find(e => e.feature === 'priority_execution')?.allowed || false,
      },
      historyAccess: {
        allowed: true,
      },
    }
  }
  
  // No org subscription, return personal
  return {
    execution: {
      allowed: personalEntitlements.find(e => e.feature === 'execution')?.allowed || false,
      limitValue: personalEntitlements.find(e => e.feature === 'execution')?.limitValue,
    },
    monitors: {
      allowed: personalEntitlements.find(e => e.feature === 'monitors')?.allowed || false,
      limitValue: personalEntitlements.find(e => e.feature === 'monitors')?.limitValue,
    },
    responsibilities: {
      allowed: personalEntitlements.find(e => e.feature === 'responsibilities')?.allowed || false,
      limitValue: personalEntitlements.find(e => e.feature === 'responsibilities')?.limitValue,
    },
    priorityExecution: {
      allowed: personalEntitlements.find(e => e.feature === 'priority_execution')?.allowed || false,
    },
    historyAccess: {
      allowed: personalEntitlements.find(e => e.feature === 'history_access')?.allowed || false,
    },
  }
}

/**
 * Transfer subscription from user to organization
 */
export async function transferSubscriptionToOrganization(
  userId: string,
  organizationId: string
): Promise<void> {
  const supabase = await createClient()
  
  // Get user's active subscription
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .single()
  
  if (!subscription) {
    throw new Error('No active subscription found')
  }
  
  // Update subscription to organization
  await supabase
    .from('subscriptions')
    .update({
      organization_id: organizationId,
      user_id: null, // Remove user_id when org-owned
      updated_at: new Date().toISOString(),
    })
    .eq('id', subscription.id)
  
  // Update organization billing owner
  await supabase
    .from('organizations')
    .update({
      billing_owner_user_id: userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', organizationId)
  
  // Activate entitlements for all org members
  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
  
  if (members) {
    for (const member of members) {
      await activatePlanEntitlements(member.user_id, subscription.plan_id)
    }
  }
  
  // Log activity
  const { logOrganizationActivity } = await import('./activity')
  await logOrganizationActivity(
    organizationId,
    userId,
    'payment_updated',
    'subscription',
    subscription.id,
    { action: 'transferred_to_organization' }
  )
}
