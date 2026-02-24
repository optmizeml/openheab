/**
 * PHASE 5: Grace Period Handling
 * 
 * If payment fails:
 * - status → past_due
 * - allow execution for 48 hours
 * - show gentle reminders
 * 
 * After 48h:
 * - pause responsibilities
 * - do not delete them
 */

import { createClient } from '@/lib/supabase/server'
import { checkEntitlement } from './entitlements'

/**
 * Check if user is in grace period
 */
export async function isInGracePeriod(userId: string): Promise<boolean> {
  const supabase = await createClient()
  
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('status, grace_period_ends_at')
    .eq('user_id', userId)
    .single()
  
  if (!subscription) {
    return false
  }
  
  if (subscription.status !== 'past_due') {
    return false
  }
  
  if (!subscription.grace_period_ends_at) {
    return false
  }
  
  const graceEnd = new Date(subscription.grace_period_ends_at)
  const now = new Date()
  
  return now < graceEnd
}

/**
 * Check if grace period has expired and pause responsibilities if needed
 */
export async function checkGracePeriodExpiry(userId: string): Promise<void> {
  const supabase = await createClient()
  
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('status, grace_period_ends_at')
    .eq('user_id', userId)
    .single()
  
  if (!subscription || subscription.status !== 'past_due') {
    return
  }
  
  if (!subscription.grace_period_ends_at) {
    return
  }
  
  const graceEnd = new Date(subscription.grace_period_ends_at)
  const now = new Date()
  
  // Grace period expired - pause responsibilities
  if (now >= graceEnd) {
    await supabase
      .from('responsibilities')
      .update({
        state: 'paused',
        paused_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .in('state', ['stable', 'scaling', 'under_converting'])
  }
}

/**
 * Enhanced entitlement check that respects grace period
 */
export async function checkEntitlementWithGrace(
  userId: string,
  feature: 'execution' | 'monitors' | 'responsibilities' | 'priority_execution' | 'history_access'
): Promise<{ allowed: boolean; reason?: string; inGracePeriod?: boolean }> {
  const inGrace = await isInGracePeriod(userId)
  
  if (inGrace) {
    // Allow during grace period
    return {
      allowed: true,
      inGracePeriod: true,
      reason: 'Grace period active (48 hours remaining)',
    }
  }
  
  // Check grace period expiry
  await checkGracePeriodExpiry(userId)
  
  // Normal entitlement check
  return await checkEntitlement(userId, feature)
}
