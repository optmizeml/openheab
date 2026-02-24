/**
 * Distribution Engine
 * 
 * PHASE 14 — DISTRIBUTION ENGINE
 * 
 * Build viral proof:
 * - Shareable outcome receipts
 * - Time saved metrics
 * - Public proof pages
 * - Referral loops
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
import { ExecutionPlan } from './planner'

export interface OutcomeReceipt {
  id: string
  runId: string
  userId: string
  task: string
  outcome: string
  timeSaved: number // minutes
  actionsCompleted: number
  proofBundle?: {
    screenshots?: string[]
    links?: string[]
    receipts?: string[]
    timestamps?: string[]
  }
  shareableUrl: string
  publicUrl?: string
  createdAt: string
}

export interface TimeSavedMetrics {
  totalTimeSaved: number // minutes
  tasksCompleted: number
  averageTimePerTask: number
  timeSavedToday: number
  timeSavedThisWeek: number
  timeSavedThisMonth: number
}

export interface PublicProofPage {
  id: string
  receiptId: string
  publicSlug: string
  title: string
  description: string
  outcome: string
  timeSaved: number
  actionsCompleted: number
  proofBundle?: Record<string, any>
  viewCount: number
  shareCount: number
  createdAt: string
}

export interface Referral {
  id: string
  referrerId: string
  referredId?: string
  referralCode: string
  status: 'pending' | 'completed' | 'expired'
  reward?: {
    type: 'credits' | 'feature' | 'discount'
    amount?: number
    description: string
  }
  createdAt: string
  completedAt?: string
}

/**
 * Create shareable outcome receipt
 */
export async function createOutcomeReceipt(
  runId: string,
  userId: string,
  task: string,
  outcome: string,
  actionsCompleted: number,
  timeSaved: number,
  proofBundle?: Record<string, any>
): Promise<OutcomeReceipt> {
  const supabase = await createClient()

  const receiptId = `receipt_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const shareableUrl = `/receipt/${receiptId}`
  const publicSlug = `proof-${Date.now()}-${Math.random().toString(36).substring(7)}`
  const publicUrl = `/proof/${publicSlug}`

  const receipt: OutcomeReceipt = {
    id: receiptId,
    runId,
    userId,
    task,
    outcome,
    timeSaved,
    actionsCompleted,
    proofBundle,
    shareableUrl,
    publicUrl,
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('outcome_receipts').insert({
      id: receipt.id,
      run_id: runId,
      user_id: userId,
      task,
      outcome,
      time_saved: timeSaved,
      actions_completed: actionsCompleted,
      proof_bundle: proofBundle ? JSON.stringify(proofBundle) : null,
      shareable_url: shareableUrl,
      public_url: publicUrl,
      created_at: receipt.createdAt,
    })

    // Create public proof page
    await createPublicProofPage(receipt, publicSlug)

    return receipt
  } catch (error) {
    console.warn('Failed to create outcome receipt:', error)
    throw error
  }
}

/**
 * Create public proof page
 */
async function createPublicProofPage(
  receipt: OutcomeReceipt,
  publicSlug: string
): Promise<PublicProofPage> {
  const supabase = await createClient()

  const proofPage: PublicProofPage = {
    id: `proof_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    receiptId: receipt.id,
    publicSlug,
    title: `${receipt.task} - Completed`,
    description: `Completed: ${receipt.outcome}`,
    outcome: receipt.outcome,
    timeSaved: receipt.timeSaved,
    actionsCompleted: receipt.actionsCompleted,
    proofBundle: receipt.proofBundle,
    viewCount: 0,
    shareCount: 0,
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('public_proof_pages').insert({
      id: proofPage.id,
      receipt_id: receipt.id,
      public_slug: publicSlug,
      title: proofPage.title,
      description: proofPage.description,
      outcome: proofPage.outcome,
      time_saved: proofPage.timeSaved,
      actions_completed: proofPage.actionsCompleted,
      proof_bundle: proofPage.proofBundle ? JSON.stringify(proofPage.proofBundle) : null,
      view_count: 0,
      share_count: 0,
      created_at: proofPage.createdAt,
    })

    return proofPage
  } catch (error) {
    console.warn('Failed to create public proof page:', error)
    throw error
  }
}

/**
 * Get public proof page by slug
 */
export async function getPublicProofPage(slug: string): Promise<PublicProofPage | null> {
  const supabase = await createClient()

  try {
    const { data: page } = await supabase
      .from('public_proof_pages')
      .select('*')
      .eq('public_slug', slug)
      .single()

    if (!page) {
      return null
    }

    // Increment view count
    await supabase
      .from('public_proof_pages')
      .update({ view_count: (page.view_count || 0) + 1 })
      .eq('id', page.id)

    return {
      id: page.id,
      receiptId: page.receipt_id,
      publicSlug: page.public_slug,
      title: page.title,
      description: page.description,
      outcome: page.outcome,
      timeSaved: page.time_saved,
      actionsCompleted: page.actions_completed,
      proofBundle: page.proof_bundle ? JSON.parse(page.proof_bundle) : undefined,
      viewCount: (page.view_count || 0) + 1,
      shareCount: page.share_count || 0,
      createdAt: page.created_at,
    }
  } catch (error) {
    console.warn('Failed to get public proof page:', error)
    return null
  }
}

/**
 * Track share of proof page
 */
export async function trackProofPageShare(slug: string): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.rpc('increment_share_count', { page_slug: slug })
  } catch (error) {
    // Fallback to manual update
    const { data: page } = await supabase
      .from('public_proof_pages')
      .select('share_count')
      .eq('public_slug', slug)
      .single()

    if (page) {
      await supabase
        .from('public_proof_pages')
        .update({ share_count: (page.share_count || 0) + 1 })
        .eq('public_slug', slug)
    }
  }
}

/**
 * Calculate time saved metrics
 */
export async function calculateTimeSavedMetrics(userId: string): Promise<TimeSavedMetrics> {
  const supabase = await createClient()

  try {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000)
    const monthAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000)

    // Get all receipts for user
    const { data: allReceipts } = await supabase
      .from('outcome_receipts')
      .select('time_saved, created_at')
      .eq('user_id', userId)

    if (!allReceipts || allReceipts.length === 0) {
      return {
        totalTimeSaved: 0,
        tasksCompleted: 0,
        averageTimePerTask: 0,
        timeSavedToday: 0,
        timeSavedThisWeek: 0,
        timeSavedThisMonth: 0,
      }
    }

    const totalTimeSaved = allReceipts.reduce((sum, r) => sum + (r.time_saved || 0), 0)
    const tasksCompleted = allReceipts.length
    const averageTimePerTask = totalTimeSaved / tasksCompleted

    const timeSavedToday = allReceipts
      .filter(r => new Date(r.created_at) >= today)
      .reduce((sum, r) => sum + (r.time_saved || 0), 0)

    const timeSavedThisWeek = allReceipts
      .filter(r => new Date(r.created_at) >= weekAgo)
      .reduce((sum, r) => sum + (r.time_saved || 0), 0)

    const timeSavedThisMonth = allReceipts
      .filter(r => new Date(r.created_at) >= monthAgo)
      .reduce((sum, r) => sum + (r.time_saved || 0), 0)

    return {
      totalTimeSaved,
      tasksCompleted,
      averageTimePerTask,
      timeSavedToday,
      timeSavedThisWeek,
      timeSavedThisMonth,
    }
  } catch (error) {
    console.warn('Failed to calculate time saved metrics:', error)
    return {
      totalTimeSaved: 0,
      tasksCompleted: 0,
      averageTimePerTask: 0,
      timeSavedToday: 0,
      timeSavedThisWeek: 0,
      timeSavedThisMonth: 0,
    }
  }
}

/**
 * Generate referral code
 */
export async function generateReferralCode(userId: string): Promise<Referral> {
  const supabase = await createClient()

  const referralCode = `REF-${userId.substring(0, 8).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`

  const referral: Referral = {
    id: `ref_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    referrerId: userId,
    referralCode,
    status: 'pending',
    reward: {
      type: 'credits',
      amount: 100,
      description: '100 credits for you and your friend',
    },
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('referrals').insert({
      id: referral.id,
      referrer_id: userId,
      referral_code: referralCode,
      status: referral.status,
      reward: JSON.stringify(referral.reward),
      created_at: referral.createdAt,
    })

    return referral
  } catch (error) {
    console.warn('Failed to generate referral code:', error)
    throw error
  }
}

/**
 * Use referral code
 */
export async function useReferralCode(
  referralCode: string,
  newUserId: string
): Promise<Referral> {
  const supabase = await createClient()

  try {
    // Find referral
    const { data: referral } = await supabase
      .from('referrals')
      .select('*')
      .eq('referral_code', referralCode)
      .eq('status', 'pending')
      .single()

    if (!referral) {
      throw new Error('Invalid or expired referral code')
    }

    // Check if user is referring themselves
    if (referral.referrer_id === newUserId) {
      throw new Error('Cannot use your own referral code')
    }

    // Update referral
    const updatedReferral: Referral = {
      id: referral.id,
      referrerId: referral.referrer_id,
      referredId: newUserId,
      referralCode: referral.referral_code,
      status: 'completed',
      reward: referral.reward ? JSON.parse(referral.reward) : undefined,
      createdAt: referral.created_at,
      completedAt: new Date().toISOString(),
    }

    await supabase
      .from('referrals')
      .update({
        referred_id: newUserId,
        status: 'completed',
        completed_at: updatedReferral.completedAt,
      })
      .eq('id', referral.id)

    // Apply rewards to both users
    const { addCredits } = await import('@/lib/billing/credits')
    await addCredits(referral.referrer_id, 100, 'referral_reward', referral.id)
    await addCredits(newUserId, 100, 'referral_signup', referral.id)

    return updatedReferral
  } catch (error) {
    console.warn('Failed to use referral code:', error)
    throw error
  }
}

/**
 * Get user referrals
 */
export async function getUserReferrals(userId: string): Promise<Referral[]> {
  const supabase = await createClient()

  try {
    const { data: referrals } = await supabase
      .from('referrals')
      .select('*')
      .eq('referrer_id', userId)
      .order('created_at', { ascending: false })

    if (!referrals) {
      return []
    }

    return referrals.map(r => ({
      id: r.id,
      referrerId: r.referrer_id,
      referredId: r.referred_id,
      referralCode: r.referral_code,
      status: r.status,
      reward: r.reward ? JSON.parse(r.reward) : undefined,
      createdAt: r.created_at,
      completedAt: r.completed_at,
    }))
  } catch (error) {
    console.warn('Failed to get user referrals:', error)
    return []
  }
}

/**
 * Generate shareable receipt message
 */
export async function generateShareableReceiptMessage(
  receipt: OutcomeReceipt
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Generate a shareable social media message for this outcome receipt.

Task: "${receipt.task}"
Outcome: "${receipt.outcome}"
Time Saved: ${receipt.timeSaved} minutes
Actions Completed: ${receipt.actionsCompleted}
${receipt.publicUrl ? `Proof Page: ${receipt.publicUrl}` : ''}

Generate a concise, engaging message that:
- Highlights the value (time saved, tasks completed)
- Includes a call to action
- Is shareable on social media
- Is authentic and not overly promotional

Keep it under 280 characters.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a social media message generator. Create engaging, shareable messages.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.7,
    })

    return response.choices[0]?.message?.content || `Just saved ${receipt.timeSaved} minutes with ExecuteOS! ${receipt.publicUrl || ''}`
  } catch (error) {
    console.warn('Failed to generate shareable message:', error)
    return `Just saved ${receipt.timeSaved} minutes with ExecuteOS! ${receipt.publicUrl || ''}`
  }
}

/**
 * Estimate time saved for a plan
 */
export function estimateTimeSaved(plan: ExecutionPlan): number {
  // Simple estimation: assume each step takes 2-5 minutes on average
  // More complex steps take longer
  let totalMinutes = 0

  for (const step of plan.steps) {
    const stepComplexity = step.requiredCapabilities.length
    const baseTime = 2 // Base 2 minutes per step
    const complexityMultiplier = stepComplexity * 0.5 // 0.5 minutes per capability
    totalMinutes += baseTime + complexityMultiplier
  }

  return Math.round(totalMinutes)
}

/**
 * Get receipt by ID
 */
export async function getReceipt(receiptId: string): Promise<OutcomeReceipt | null> {
  const supabase = await createClient()

  try {
    const { data: receipt } = await supabase
      .from('outcome_receipts')
      .select('*')
      .eq('id', receiptId)
      .single()

    if (!receipt) {
      return null
    }

    return {
      id: receipt.id,
      runId: receipt.run_id,
      userId: receipt.user_id,
      task: receipt.task,
      outcome: receipt.outcome,
      timeSaved: receipt.time_saved,
      actionsCompleted: receipt.actions_completed,
      proofBundle: receipt.proof_bundle ? JSON.parse(receipt.proof_bundle) : undefined,
      shareableUrl: receipt.shareable_url,
      publicUrl: receipt.public_url,
      createdAt: receipt.created_at,
    }
  } catch (error) {
    console.warn('Failed to get receipt:', error)
    return null
  }
}
