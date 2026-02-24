/**
 * V6 — Monetization Hardening
 * Grace period = 7 days
 * On downgrade: do not kill active executions, block new activations beyond tier
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export const GRACE_PERIOD_DAYS = 7

/**
 * Check if organization is in grace period
 */
export async function isInGracePeriod(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ inGracePeriod: boolean; gracePeriodEndsAt?: string }> {
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('status, grace_period_ends_at, cancel_at_period_end')
    .eq('organization_id', organizationId)
    .maybeSingle()
  
  if (!subscription) {
    return { inGracePeriod: false }
  }
  
  const sub = subscription as { status: string; grace_period_ends_at?: string; cancel_at_period_end?: boolean }
  
  // Check if subscription is canceled but still in grace period
  if (sub.status === 'canceled' && sub.grace_period_ends_at) {
    const graceEnd = new Date(sub.grace_period_ends_at)
    const now = new Date()
    
    if (graceEnd > now) {
      return {
        inGracePeriod: true,
        gracePeriodEndsAt: sub.grace_period_ends_at,
      }
    }
  }
  
  return { inGracePeriod: false }
}

/**
 * Check if organization can activate new executions (not blocked by downgrade)
 */
export async function canActivateNewExecution(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ allowed: boolean; reason?: string }> {
  const graceCheck = await isInGracePeriod(supabase, organizationId)
  
  // In grace period: allow new activations
  if (graceCheck.inGracePeriod) {
    return { allowed: true }
  }
  
  // Check subscription status
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('status, plan_id')
    .eq('organization_id', organizationId)
    .maybeSingle()
  
  if (!subscription) {
    return { allowed: false, reason: 'No active subscription' }
  }
  
  const sub = subscription as { status: string; plan_id: string }
  
  // Active subscription: allow
  if (sub.status === 'active') {
    return { allowed: true }
  }
  
  // Canceled without grace period: block new activations
  return {
    allowed: false,
    reason: 'Subscription canceled. Active executions will continue, but new activations are blocked.',
  }
}
