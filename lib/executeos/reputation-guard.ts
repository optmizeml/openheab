/**
 * PHASE 2: Reputation Guard + Do-Not-Embarrass Policy
 * 
 * Server-side enforcement to prevent:
 * - Spam
 * - High bounce rates
 * - Reputation damage
 * - Embarrassing actions
 */

import { createClient } from '@/lib/supabase/server'

export interface ReputationMetrics {
  userId: string
  emailsSent: number
  emailsBounced: number
  emailsReplied: number
  bounceRate: number
  replyRate: number
  lastCheckedAt: string
}

export interface OutboundCap {
  type: 'email' | 'sms' | 'social_post' | 'api_call'
  limit: number
  period: 'hour' | 'day' | 'week' | 'month'
  current: number
  resetAt: string
}

/**
 * Check if action is allowed based on reputation guard
 */
export async function checkReputationGuard(
  userId: string,
  actionType: 'email' | 'sms' | 'social_post' | 'api_call',
  isFirstTimeUser: boolean = false
): Promise<{
  allowed: boolean
  reason?: string
  cap?: OutboundCap
  userActionRequired?: string
  nextStep?: string
  blockedChecks?: string[]
}> {
  const supabase = await createClient()
  
  // First-time user strict mode
  if (isFirstTimeUser) {
    // Stricter limits for first-time users
    const firstTimeCap = await getOutboundCap(userId, actionType)
    if (firstTimeCap && firstTimeCap.current >= Math.min(firstTimeCap.limit, 5)) {
      return {
        allowed: false,
        reason: 'First-time user limit reached. Please verify your account.',
        cap: firstTimeCap,
      }
    }
  }
  
  // Check outbound caps
  const cap = await getOutboundCap(userId, actionType)
  if (cap && cap.current >= cap.limit) {
    return {
      allowed: false,
      reason: `Rate limit reached: ${cap.current}/${cap.limit} ${cap.period}`,
      cap,
    }
  }
  
  // Check bounce rate
  if (actionType === 'email') {
    const metrics = await getReputationMetrics(userId)
    if (metrics.bounceRate > 0.1) { // 10% bounce rate threshold
      return {
        allowed: false,
        reason: `Bounce rate too high: ${(metrics.bounceRate * 100).toFixed(1)}%. Please verify email addresses.`,
      }
    }
  }
  
  // Check do-not-contact list
  if (actionType === 'email' || actionType === 'sms') {
    // This would check against do-not-contact list
    // For now, just allow
  }
  
  return {
    allowed: true,
  }
}

/**
 * Get outbound cap for user and action type
 */
export async function getOutboundCap(
  userId: string,
  actionType: 'email' | 'sms' | 'social_post' | 'api_call'
): Promise<OutboundCap | null> {
  const supabase = await createClient()
  
  // Get user's plan limits
  const { data: user } = await supabase
    .from('users')
    .select('plan')
    .eq('id', userId)
    .single()
  
  if (!user) {
    return null
  }
  
  // Define caps based on plan
  const planCaps: Record<string, Record<string, { limit: number; period: 'hour' | 'day' | 'week' | 'month' }>> = {
    FREE: {
      email: { limit: 10, period: 'day' },
      sms: { limit: 5, period: 'day' },
      social_post: { limit: 3, period: 'day' },
      api_call: { limit: 100, period: 'hour' },
    },
    PRO: {
      email: { limit: 100, period: 'day' },
      sms: { limit: 50, period: 'day' },
      social_post: { limit: 20, period: 'day' },
      api_call: { limit: 1000, period: 'hour' },
    },
    ELITE: {
      email: { limit: 1000, period: 'day' },
      sms: { limit: 500, period: 'day' },
      social_post: { limit: 100, period: 'day' },
      api_call: { limit: 10000, period: 'hour' },
    },
  }
  
  const plan = (user as any).plan || 'FREE'
  const capConfig = planCaps[plan]?.[actionType]
  
  if (!capConfig) {
    return null
  }
  
  // Get current usage
  const { data: usage } = await supabase
    .from('action_usage')
    .select('count, period_start')
    .eq('user_id', userId)
    .eq('action_type', actionType)
    .order('period_start', { ascending: false })
    .limit(1)
    .single()
  
  const current = usage?.count || 0
  const resetAt = usage?.period_start 
    ? new Date(new Date(usage.period_start).getTime() + getPeriodMs(capConfig.period)).toISOString()
    : new Date(Date.now() + getPeriodMs(capConfig.period)).toISOString()
  
  return {
    type: actionType,
    limit: capConfig.limit,
    period: capConfig.period,
    current,
    resetAt,
  }
}

/**
 * Get reputation metrics for user
 */
export async function getReputationMetrics(userId: string): Promise<ReputationMetrics> {
  const supabase = await createClient()
  
  // Get email metrics
  const { data: emails } = await supabase
    .from('execution_actions')
    .select('status, metadata')
    .eq('user_id', userId)
    .eq('action_type', 'email.send')
    .order('created_at', { ascending: false })
    .limit(100)
  
  const emailsSent = emails?.length || 0
  const emailsBounced = emails?.filter(e => e.status === 'bounced' || e.metadata?.bounced).length || 0
  const emailsReplied = emails?.filter(e => e.status === 'replied' || e.metadata?.replied).length || 0
  
  const bounceRate = emailsSent > 0 ? emailsBounced / emailsSent : 0
  const replyRate = emailsSent > 0 ? emailsReplied / emailsSent : 0
  
  return {
    userId,
    emailsSent,
    emailsBounced,
    emailsReplied,
    bounceRate,
    replyRate,
    lastCheckedAt: new Date().toISOString(),
  }
}

/**
 * Record action usage for rate limiting
 */
export async function recordActionUsage(
  userId: string,
  actionType: 'email' | 'sms' | 'social_post' | 'api_call'
): Promise<void> {
  const supabase = await createClient()
  
  const cap = await getOutboundCap(userId, actionType)
  if (!cap) {
    return
  }
  
  const now = new Date()
  const periodStart = getPeriodStart(now, cap.period)
  
  // Upsert usage count
  const { error } = await supabase
    .from('action_usage')
    .upsert({
      user_id: userId,
      action_type: actionType,
      period_start: periodStart.toISOString(),
      count: 1,
      updated_at: now.toISOString(),
    }, {
      onConflict: 'user_id,action_type,period_start',
      ignoreDuplicates: false,
    })
  
  if (error) {
    console.warn('Failed to record action usage:', error)
  }
}

/**
 * Get period start timestamp
 */
function getPeriodStart(date: Date, period: 'hour' | 'day' | 'week' | 'month'): Date {
  const start = new Date(date)
  
  switch (period) {
    case 'hour':
      start.setMinutes(0, 0, 0)
      break
    case 'day':
      start.setHours(0, 0, 0, 0)
      break
    case 'week':
      start.setDate(start.getDate() - start.getDay())
      start.setHours(0, 0, 0, 0)
      break
    case 'month':
      start.setDate(1)
      start.setHours(0, 0, 0, 0)
      break
  }
  
  return start
}

/**
 * Get period duration in milliseconds
 */
function getPeriodMs(period: 'hour' | 'day' | 'week' | 'month'): number {
  switch (period) {
    case 'hour':
      return 60 * 60 * 1000
    case 'day':
      return 24 * 60 * 60 * 1000
    case 'week':
      return 7 * 24 * 60 * 60 * 1000
    case 'month':
      return 30 * 24 * 60 * 60 * 1000
  }
}

/**
 * Check do-not-contact list
 */
export async function checkDoNotContact(
  userId: string,
  contactType: 'email' | 'phone',
  contactValue: string
): Promise<boolean> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('do_not_contact')
    .select('id')
    .eq('user_id', userId)
    .eq('contact_type', contactType)
    .eq('contact_value', contactValue.toLowerCase())
    .single()
  
  return !!data
}

/**
 * Compatibility: Check if capability is third-party action
 */
export function isThirdPartyAction(capabilityId: string): boolean {
  return [
    'email.send',
    'sms.send',
    'social.post',
    'browser.submit',
    'calendar.create',
  ].some(action => capabilityId.includes(action))
}

/**
 * Compatibility: Get blocked action message
 */
export function getBlockedActionMessage(result: {
  allowed: boolean
  reason?: string
  userActionRequired?: string
  nextStep?: string
  blockedChecks?: string[]
}): string {
  if (result.userActionRequired) {
    return result.userActionRequired
  }
  if (result.reason) {
    return result.reason
  }
  return 'Action blocked by reputation guard'
}

/**
 * Compatibility: Legacy checkReputationGuard signature
 */
export async function checkReputationGuardLegacy(
  capabilityId: string,
  context: any,
  routerOutput: any,
  input: any
): Promise<{
  allowed: boolean
  reason?: string
  userActionRequired?: string
  nextStep?: string
  blockedChecks?: string[]
}> {
  const userId = context.userId
  if (!userId) {
    return {
      allowed: false,
      reason: 'User ID required',
    }
  }
  
  // Map capability to action type
  let actionType: 'email' | 'sms' | 'social_post' | 'api_call' = 'api_call'
  if (capabilityId.includes('email.send')) {
    actionType = 'email'
  } else if (capabilityId.includes('sms.send')) {
    actionType = 'sms'
  } else if (capabilityId.includes('social') || capabilityId.includes('post')) {
    actionType = 'social_post'
  }
  
  const isFirstTimeUser = await checkFirstTimeUser(userId)
  
  return checkReputationGuard(userId, actionType, isFirstTimeUser)
}

/**
 * Check if user is first-time user
 */
async function checkFirstTimeUser(userId: string): Promise<boolean> {
  try {
    const supabase = await createClient()
    const { data: user } = await supabase
      .from('users')
      .select('created_at')
      .eq('id', userId)
      .single()
    
    if (!user) {
      return true
    }
    
    const accountAge = Date.now() - new Date(user.created_at).getTime()
    const sevenDays = 7 * 24 * 60 * 60 * 1000
    
    return accountAge < sevenDays
  } catch (error) {
    return true
  }
}
