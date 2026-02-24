/**
 * Execution Safety Lockdown
 * Phase 3: Comprehensive safety enforcement
 * 
 * Rules:
 * - Strict defaults for first-time users
 * - Approval gating for irreversible actions
 * - Hard caps for email, SMS, browser actions
 * - Do-not-contact enforcement
 * - Bounce + negative sentiment stop rules
 */

import { createClient } from '@/lib/supabase/server'
import { getUserPlan, getDailyExecutionCount } from './plans'

export interface SafetyCheckResult {
  allowed: boolean
  reason?: string
  requiresApproval?: boolean
  userActionRequired?: string
  metrics?: {
    emailCount?: number
    emailLimit?: number
    smsCount?: number
    smsLimit?: number
    browserCount?: number
    browserLimit?: number
    bounceRate?: number
    replyRate?: number
  }
}

/**
 * Check if user is first-time (account created < 7 days ago OR no successful outcomes)
 */
async function isFirstTimeUser(userId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data: profile } = await supabase
    .from('profiles')
    .select('created_at')
    .eq('id', userId)
    .single()

  if (!profile?.created_at) {
    return true // Assume first-time if no profile
  }

  const accountAge = Date.now() - new Date(profile.created_at).getTime()
  const isNewAccount = accountAge < 7 * 24 * 60 * 60 * 1000 // 7 days

  // Also check for successful outcomes (goals completed successfully)
  const { count: successfulGoals } = await supabase
    .from('goals')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'completed')
    .limit(1)

  // User is "first-time" if: new account (< 7 days) OR no successful outcomes yet
  return isNewAccount || (successfulGoals || 0) === 0
}

/**
 * Get strict defaults for first-time users
 */
function getStrictDefaults(isFirstTime: boolean): {
  maxEmailsPerDay: number
  maxSmsPerDay: number
  maxBrowserActionsPerDay: number
  riskTolerance: 'low' | 'medium' | 'high'
} {
  if (isFirstTime) {
    return {
      maxEmailsPerDay: 5, // Very conservative for new users
      maxSmsPerDay: 3,
      maxBrowserActionsPerDay: 2,
      riskTolerance: 'low', // Require approval for more actions
    }
  }

  // Established users get plan-based limits
  return {
    maxEmailsPerDay: 50,
    maxSmsPerDay: 20,
    maxBrowserActionsPerDay: 10,
    riskTolerance: 'medium',
  }
}

/**
 * Check do-not-contact list
 */
export async function checkDoNotContactList(
  userId: string,
  recipient: string
): Promise<{ allowed: boolean; reason?: string }> {
  const supabase = await createClient()
  const { data: blocked } = await supabase
    .from('do_not_contact')
    .select('*')
    .eq('user_id', userId)
    .eq('email', recipient.toLowerCase())
    .single()

  if (blocked) {
    return {
      allowed: false,
      reason: `Email ${recipient} is on do-not-contact list (${blocked.reason || 'blocked'})`,
    }
  }

  return { allowed: true }
}

/**
 * Check email safety (caps + do-not-contact + bounce monitoring)
 */
export async function checkEmailSafety(
  userId: string,
  recipient: string
): Promise<SafetyCheckResult> {
  const isFirstTime = await isFirstTimeUser(userId)
  const defaults = getStrictDefaults(isFirstTime)
  const plan = await getUserPlan(userId)
  const current = await getDailyExecutionCount(userId)

  // Check do-not-contact list FIRST
  const doNotContactCheck = await checkDoNotContactList(userId, recipient)
  if (!doNotContactCheck.allowed) {
    return {
      allowed: false,
      reason: doNotContactCheck.reason,
      userActionRequired: 'This email is blocked. Remove from do-not-contact list to continue.',
    }
  }

  // Check daily email cap (use stricter limit for first-time users)
  const emailLimit = isFirstTime ? defaults.maxEmailsPerDay : plan.dailyEmailCap
  if (current.emailCount >= emailLimit) {
    return {
      allowed: false,
      reason: `Daily email cap reached (${current.emailCount}/${emailLimit})`,
      userActionRequired: isFirstTime
        ? 'You\'ve reached your daily limit. This limit increases as your account matures.'
        : `Upgrade to ${plan.planTier === 'FREE' ? 'PRO' : 'ELITE'} to increase your limit.`,
      metrics: {
        emailCount: current.emailCount,
        emailLimit,
      },
    }
  }

  // Check bounce rate (last 7 days)
  const supabase = await createClient()
  const weekAgo = new Date()
  weekAgo.setDate(weekAgo.getDate() - 7)

  const { data: recentEmails } = await supabase
    .from('sent_emails')
    .select('bounced, replied')
    .eq('user_id', userId)
    .gte('sent_at', weekAgo.toISOString())

  const totalSent = recentEmails?.length || 0
  const bounced = recentEmails?.filter((e: any) => e.bounced).length || 0
  const replied = recentEmails?.filter((e: any) => e.replied).length || 0

  const bounceRate = totalSent > 0 ? (bounced / totalSent) * 100 : 0
  const replyRate = totalSent > 0 ? (replied / totalSent) * 100 : 0

  // Stop if bounce rate > 10% (or > 5% for first-time users)
  const bounceThreshold = isFirstTime ? 5 : 10
  if (totalSent > 0 && bounceRate > bounceThreshold) {
    return {
      allowed: false,
      reason: `High bounce rate detected (${bounceRate.toFixed(1)}%). Pausing email sends for reputation safety.`,
      userActionRequired: 'Review your email list and messaging. High bounce rates can damage your sender reputation.',
      metrics: {
        bounceRate,
        replyRate,
        emailCount: current.emailCount,
        emailLimit,
      },
    }
  }

  // Stop if reply rate < 2% after 20+ emails (or 10+ for first-time users)
  const replyThreshold = isFirstTime ? 10 : 20
  if (totalSent > replyThreshold && replyRate < 2) {
    return {
      allowed: false,
      reason: `Low reply rate (${replyRate.toFixed(1)}%). Pausing email sends to review messaging.`,
      userActionRequired: 'Consider improving your email subject lines and personalization.',
      metrics: {
        bounceRate,
        replyRate,
        emailCount: current.emailCount,
        emailLimit,
      },
    }
  }

  return {
    allowed: true,
    metrics: {
      emailCount: current.emailCount,
      emailLimit,
      bounceRate,
      replyRate,
    },
  }
}

/**
 * Check SMS safety (caps)
 */
export async function checkSmsSafety(userId: string): Promise<SafetyCheckResult> {
  const isFirstTime = await isFirstTimeUser(userId)
  const defaults = getStrictDefaults(isFirstTime)

  const supabase = await createClient()
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  // Count SMS sent today (from audit log)
  const { count: smsCount } = await supabase
    .from('execution_audit')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('capability', 'sms.send')
    .gte('created_at', todayStart.toISOString())

  const smsLimit = defaults.maxSmsPerDay

  if ((smsCount || 0) >= smsLimit) {
    return {
      allowed: false,
      reason: `Daily SMS cap reached (${smsCount}/${smsLimit})`,
      userActionRequired: isFirstTime
        ? 'You\'ve reached your daily SMS limit. This limit increases as your account matures.'
        : 'Upgrade to increase your SMS limit.',
      metrics: {
        smsCount: smsCount || 0,
        smsLimit,
      },
    }
  }

  return {
    allowed: true,
    metrics: {
      smsCount: smsCount || 0,
      smsLimit,
    },
  }
}

/**
 * Check browser action safety (caps + approval)
 */
export async function checkBrowserSafety(
  userId: string,
  actionType: 'navigate' | 'click' | 'type' | 'extract' | 'submit_form' | 'download' | 'upload'
): Promise<SafetyCheckResult> {
  const isFirstTime = await isFirstTimeUser(userId)
  const defaults = getStrictDefaults(isFirstTime)

  // High-risk actions always require approval
  if (actionType === 'submit_form' || actionType === 'upload') {
    return {
      allowed: true, // Allowed but requires approval
      requiresApproval: true,
      reason: 'Form submission and file uploads require approval for safety',
      userActionRequired: 'Review and approve this action before it executes.',
    }
  }

  // Check daily browser action cap
  const supabase = await createClient()
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  const { count: browserCount } = await supabase
    .from('execution_audit')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .like('capability', 'web.%')
    .gte('created_at', todayStart.toISOString())

  const browserLimit = defaults.maxBrowserActionsPerDay

  if ((browserCount || 0) >= browserLimit) {
    return {
      allowed: false,
      reason: `Daily browser action cap reached (${browserCount}/${browserLimit})`,
      userActionRequired: isFirstTime
        ? 'You\'ve reached your daily browser action limit. This limit increases as your account matures.'
        : 'Upgrade to increase your browser action limit.',
      metrics: {
        browserCount: browserCount || 0,
        browserLimit,
      },
    }
  }

  return {
    allowed: true,
    metrics: {
      browserCount: browserCount || 0,
      browserLimit,
    },
  }
}

/**
 * Check if action requires approval based on risk and user status
 */
export async function requiresApproval(
  userId: string,
  capabilityId: string,
  riskLevel: 'low' | 'medium' | 'high'
): Promise<{ requiresApproval: boolean; reason?: string }> {
  const isFirstTime = await isFirstTimeUser(userId)
  const defaults = getStrictDefaults(isFirstTime)

  // High-risk actions always require approval
  if (riskLevel === 'high') {
    return {
      requiresApproval: true,
      reason: 'High-risk actions require approval',
    }
  }

  // First-time users require approval for medium-risk actions
  if (isFirstTime && riskLevel === 'medium') {
    return {
      requiresApproval: true,
      reason: 'New accounts require approval for medium-risk actions',
    }
  }

  // Irreversible actions always require approval
  const irreversibleActions = [
    'email.send',
    'web.submit_form',
    'web.upload_file',
    'calendar.cancel_event',
    'hubspot.create_deal',
  ]

  if (irreversibleActions.includes(capabilityId)) {
    return {
      requiresApproval: true,
      reason: 'This action cannot be undone and requires approval',
    }
  }

  return {
    requiresApproval: false,
  }
}

/**
 * Get risk tolerance for user
 */
export async function getUserRiskTolerance(userId: string): Promise<'low' | 'medium' | 'high'> {
  const isFirstTime = await isFirstTimeUser(userId)
  const defaults = getStrictDefaults(isFirstTime)
  return defaults.riskTolerance
}
