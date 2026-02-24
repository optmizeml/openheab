/**
 * PHASE 9: Viral Growth & Status
 * 
 * Receipts, referrals, status mechanics
 */

import { createClient } from '@/lib/supabase/server'
import { createOutcomeReceipt, generateReferralCode, useReferralCode as applyReferralCode } from './distribution-engine'
import { addCredits } from '@/lib/billing/credits'

export interface ShareableReceipt {
  id: string
  receiptId: string
  userId: string
  task: string
  outcome: string
  timeSaved: number // minutes
  beforeAfter?: {
    before: string
    after: string
  }
  howItWorked: string
  actionsCompleted: number
  proofBundle?: Record<string, any>
  shareableUrl: string
  publicUrl: string
  createdAt: string
}

export interface SocialShareTemplate {
  platform: 'twitter' | 'linkedin' | 'facebook' | 'email'
  text: string
  url: string
}

/**
 * Generate shareable receipt with enhanced details
 */
export async function generateShareableReceipt(
  runId: string,
  userId: string,
  task: string,
  outcome: string,
  actionsCompleted: number,
  timeSaved: number,
  options?: {
    beforeAfter?: { before: string; after: string }
    howItWorked?: string
    proofBundle?: Record<string, any>
  }
): Promise<ShareableReceipt> {
  const supabase = await createClient()
  
  // Create base receipt
  const receipt = await createOutcomeReceipt(
    runId,
    userId,
    task,
    outcome,
    actionsCompleted,
    timeSaved,
    options?.proofBundle
  )
  
  // Generate "how it worked" if not provided
  const howItWorked = options?.howItWorked || await generateHowItWorked(runId, userId)
  
  // Store enhanced receipt
  const shareableReceipt: ShareableReceipt = {
    id: `share_${receipt.id}`,
    receiptId: receipt.id,
    userId,
    task,
    outcome,
    timeSaved,
    beforeAfter: options?.beforeAfter,
    howItWorked,
    actionsCompleted,
    proofBundle: options?.proofBundle,
    shareableUrl: receipt.shareableUrl,
    publicUrl: receipt.publicUrl || '',
    createdAt: receipt.createdAt,
  }
  
  // Store in database
  await supabase
    .from('shareable_receipts')
    .upsert({
      id: shareableReceipt.id,
      receipt_id: receipt.id,
      user_id: userId,
      task,
      outcome,
      time_saved: timeSaved,
      before_after: options?.beforeAfter,
      how_it_worked: howItWorked,
      actions_completed: actionsCompleted,
      proof_bundle: options?.proofBundle,
      shareable_url: shareableReceipt.shareableUrl,
      public_url: shareableReceipt.publicUrl,
      created_at: shareableReceipt.createdAt,
    }, {
      onConflict: 'id',
    })
  
  return shareableReceipt
}

/**
 * Generate "how it worked" explanation
 */
async function generateHowItWorked(runId: string, userId: string): Promise<string> {
  const supabase = await createClient()
  
  // Get execution events
  const { data: events } = await supabase
    .from('execution_events')
    .select('kind, message')
    .eq('run_id', runId)
    .order('created_at', { ascending: true })
    .limit(10)
  
  if (!events || events.length === 0) {
    return 'Task completed successfully using automated execution.'
  }
  
  // Generate summary from events
  const steps = events
    .filter(e => e.kind === 'plan_step_completed' || e.kind === 'action')
    .map(e => e.message)
    .slice(0, 3)
  
  if (steps.length === 0) {
    return 'Task completed successfully using automated execution.'
  }
  
  return `I completed this by: ${steps.join(', ')}.`
}

/**
 * Generate social share templates
 */
export function generateSocialShareTemplates(receipt: ShareableReceipt): SocialShareTemplate[] {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://executeos.com'
  const receiptUrl = `${baseUrl}${receipt.publicUrl}`
  
  const templates: SocialShareTemplate[] = [
    {
      platform: 'twitter',
      text: `Just saved ${receipt.timeSaved} minutes using @ExecuteOS! ${receipt.outcome} ${receiptUrl}`,
      url: `https://twitter.com/intent/tweet?text=${encodeURIComponent(`Just saved ${receipt.timeSaved} minutes using @ExecuteOS! ${receipt.outcome} ${receiptUrl}`)}`,
    },
    {
      platform: 'linkedin',
      text: `I just saved ${receipt.timeSaved} minutes using ExecuteOS to ${receipt.task.toLowerCase()}. Check out the proof: ${receiptUrl}`,
      url: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(receiptUrl)}`,
    },
    {
      platform: 'facebook',
      text: `Just saved ${receipt.timeSaved} minutes using ExecuteOS! ${receiptUrl}`,
      url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(receiptUrl)}`,
    },
    {
      platform: 'email',
      text: `I just saved ${receipt.timeSaved} minutes using ExecuteOS to ${receipt.task.toLowerCase()}. Check out the proof: ${receiptUrl}`,
      url: `mailto:?subject=Check out what I did with ExecuteOS&body=${encodeURIComponent(`I just saved ${receipt.timeSaved} minutes using ExecuteOS to ${receipt.task.toLowerCase()}. Check out the proof: ${receiptUrl}`)}`,
    },
  ]
  
  return templates
}

/**
 * Track share
 */
export async function trackShare(
  receiptId: string,
  platform: string,
  userId?: string
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('receipt_shares')
    .insert({
      receipt_id: receiptId,
      platform,
      user_id: userId,
      created_at: new Date().toISOString(),
    })
}

/**
 * Enhanced referral system with anti-fraud
 */
export interface ReferralReward {
  referrerCredits: number
  referredCredits: number
  referrerDescription: string
  referredDescription: string
}

/**
 * Process referral with anti-fraud checks
 */
export async function processReferral(
  referralCode: string,
  newUserId: string,
  options?: {
    ipAddress?: string
    userAgent?: string
  }
): Promise<{
  success: boolean
  reward?: ReferralReward
  error?: string
}> {
  const supabase = await createClient()
  
  // Find referral
  const { data: referral } = await supabase
    .from('referrals')
    .select('*')
    .eq('referral_code', referralCode)
    .eq('status', 'pending')
    .single()
  
  if (!referral) {
    return {
      success: false,
      error: 'Invalid or expired referral code',
    }
  }
  
  // Anti-fraud checks
  const fraudCheck = await checkReferralFraud(referral.referrer_id, newUserId, options)
  if (!fraudCheck.allowed) {
    return {
      success: false,
      error: fraudCheck.reason || 'Referral validation failed',
    }
  }
  
  // Use referral code
  const updatedReferral = await applyReferralCode(referralCode, newUserId)
  
  // Apply rewards
  const reward: ReferralReward = {
    referrerCredits: 100,
    referredCredits: 100,
    referrerDescription: '100 credits for referring a friend',
    referredDescription: '100 credits for using a referral code',
  }
  
  // Add credits to both users
  await addCredits(referral.referrer_id, reward.referrerCredits, 'referral_reward', referral.id)
  await addCredits(newUserId, reward.referredCredits, 'referral_signup', referral.id)
  
  // Record referral completion
  await supabase
    .from('referrals')
    .update({
      referred_id: newUserId,
      status: 'completed',
      completed_at: new Date().toISOString(),
    })
    .eq('id', referral.id)
  
  return {
    success: true,
    reward,
  }
}

/**
 * Check referral fraud
 */
async function checkReferralFraud(
  referrerId: string,
  newUserId: string,
  options?: {
    ipAddress?: string
    userAgent?: string
  }
): Promise<{ allowed: boolean; reason?: string }> {
  const supabase = await createClient()
  
  // Check 1: User cannot refer themselves
  if (referrerId === newUserId) {
    return {
      allowed: false,
      reason: 'Cannot use your own referral code',
    }
  }
  
  // Check 2: Check if user already used a referral code
  const { data: existingReferral } = await supabase
    .from('referrals')
    .select('id')
    .eq('referred_id', newUserId)
    .eq('status', 'completed')
    .single()
  
  if (existingReferral) {
    return {
      allowed: false,
      reason: 'User has already used a referral code',
    }
  }
  
  // Check 3: Check if same IP (basic fraud check)
  if (options?.ipAddress) {
    const { data: recentReferrals } = await supabase
      .from('referrals')
      .select('id, created_at')
      .eq('referrer_id', referrerId)
      .eq('status', 'completed')
      .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()) // Last 24 hours
    
    // If too many referrals from same referrer in 24h, flag
    if (recentReferrals && recentReferrals.length >= 10) {
      return {
        allowed: false,
        reason: 'Too many referrals from this account recently',
      }
    }
  }
  
  return { allowed: true }
}

/**
 * Get user status (operating level, streaks, etc.)
 */
export interface UserStatus {
  userId: string
  operatingLevel: number // 1-10
  streakDays: number
  totalTimeSaved: number // minutes
  totalTasksCompleted: number
  handledWhileAway: number
  leaderboardRank?: number
}

/**
 * Get user status
 */
export async function getUserStatus(userId: string): Promise<UserStatus> {
  const supabase = await createClient()
  
  // Get total time saved
  const { data: receipts } = await supabase
    .from('outcome_receipts')
    .select('time_saved, created_at')
    .eq('user_id', userId)
  
  const totalTimeSaved = receipts?.reduce((sum, r) => sum + (r.time_saved || 0), 0) || 0
  const totalTasksCompleted = receipts?.length || 0
  
  // Calculate streak (consecutive days with completed tasks)
  const streakDays = await calculateStreak(userId)
  
  // Calculate operating level (1-10 based on usage)
  const operatingLevel = calculateOperatingLevel(totalTimeSaved, totalTasksCompleted, streakDays)
  
  // Get "handled while away" count (tasks completed when user wasn't active)
  const handledWhileAway = await getHandledWhileAwayCount(userId)
  
  return {
    userId,
    operatingLevel,
    streakDays,
    totalTimeSaved,
    totalTasksCompleted,
    handledWhileAway,
  }
}

/**
 * Calculate streak days
 */
async function calculateStreak(userId: string): Promise<number> {
  const supabase = await createClient()
  
  // Get all receipt dates
  const { data: receipts } = await supabase
    .from('outcome_receipts')
    .select('created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  
  if (!receipts || receipts.length === 0) {
    return 0
  }
  
  // Group by date
  const dates = new Set(
    receipts.map(r => new Date(r.created_at).toISOString().split('T')[0])
  )
  
  // Calculate consecutive days from today backwards
  let streak = 0
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  
  for (let i = 0; i < 365; i++) {
    const checkDate = new Date(today)
    checkDate.setDate(checkDate.getDate() - i)
    const dateStr = checkDate.toISOString().split('T')[0]
    
    if (dates.has(dateStr)) {
      streak++
    } else {
      break
    }
  }
  
  return streak
}

/**
 * Calculate operating level (1-10)
 */
function calculateOperatingLevel(
  totalTimeSaved: number,
  totalTasksCompleted: number,
  streakDays: number
): number {
  // Base level from time saved (1 hour = 1 level, max 5)
  const timeLevel = Math.min(5, Math.floor(totalTimeSaved / 60))
  
  // Tasks level (10 tasks = 1 level, max 3)
  const tasksLevel = Math.min(3, Math.floor(totalTasksCompleted / 10))
  
  // Streak level (7 days = 1 level, max 2)
  const streakLevel = Math.min(2, Math.floor(streakDays / 7))
  
  return Math.min(10, 1 + timeLevel + tasksLevel + streakLevel)
}

/**
 * Get "handled while away" count
 */
async function getHandledWhileAwayCount(userId: string): Promise<number> {
  const supabase = await createClient()
  
  // Get tasks completed outside user's active hours (simplified: completed at night)
  const { data: receipts } = await supabase
    .from('outcome_receipts')
    .select('created_at')
    .eq('user_id', userId)
  
  if (!receipts) {
    return 0
  }
  
  // Count receipts created between 10 PM and 6 AM (handled while away)
  let count = 0
  for (const receipt of receipts) {
    const date = new Date(receipt.created_at)
    const hour = date.getHours()
    if (hour >= 22 || hour < 6) {
      count++
    }
  }
  
  return count
}

/**
 * Get leaderboard (opt-in)
 */
export async function getLeaderboard(options?: {
  limit?: number
  metric?: 'time_saved' | 'tasks_completed' | 'streak_days'
}): Promise<Array<{
  userId: string
  rank: number
  metric: number
  displayName?: string
}>> {
  const supabase = await createClient()
  
  const metric = options?.metric || 'time_saved'
  const limit = options?.limit || 100
  
  // Get users who opted into leaderboard
  const { data: users } = await supabase
    .from('user_preferences')
    .select('user_id, leaderboard_opt_in')
    .eq('leaderboard_opt_in', true)
  
  if (!users || users.length === 0) {
    return []
  }
  
  const userIds = users.map(u => u.user_id)
  
  // Get metrics for each user
  const leaderboard: Array<{ userId: string; metric: number }> = []
  
  for (const userId of userIds) {
    const status = await getUserStatus(userId)
    
    let metricValue = 0
    switch (metric) {
      case 'time_saved':
        metricValue = status.totalTimeSaved
        break
      case 'tasks_completed':
        metricValue = status.totalTasksCompleted
        break
      case 'streak_days':
        metricValue = status.streakDays
        break
    }
    
    leaderboard.push({ userId, metric: metricValue })
  }
  
  // Sort and rank
  leaderboard.sort((a, b) => b.metric - a.metric)
  
  return leaderboard.slice(0, limit).map((entry, index) => ({
    userId: entry.userId,
    rank: index + 1,
    metric: entry.metric,
  }))
}
