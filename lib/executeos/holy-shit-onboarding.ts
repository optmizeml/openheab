/**
 * PHASE 7: "Holy Sh*t" Onboarding
 * 
 * Onboarding that:
 * - asks 2 questions max
 * - immediately produces a real win
 * - shows a receipt + time saved
 * - invites share + referral
 */

import { createClient } from '@/lib/supabase/server'
import { generateShareableReceipt } from './viral-growth'
import { generateReferralCode } from './distribution-engine'
import { completeTask } from './universal-completion'

export interface OnboardingResult {
  success: boolean
  taskCompleted: string
  receipt?: {
    id: string
    shareableUrl: string
    timeSaved: number
  }
  referralCode?: string
  nextSteps?: string[]
}

/**
 * Run "holy sh*t" onboarding flow
 */
export async function runHolyShitOnboarding(
  userId: string,
  userContext: {
    name?: string
    email?: string
    domain?: string
  }
): Promise<OnboardingResult> {
  const supabase = await createClient()
  
  // Step 1: Ask 2 questions max
  const questions = await determineOnboardingQuestions(userId, userContext)
  
  // Step 2: Pick a guaranteed-win task
  const winTask = await pickGuaranteedWinTask(userId, userContext)
  
  // Step 3: Execute the task (REAL execution, not demo)
  // Use THINK mode for guaranteed win (content generation)
  const completionResult = await completeTask(
    {
      message: winTask,
      userId,
      routerOutput: {
        mode: 'THINK',
        domain: userContext.domain || 'general',
        confidence: 0.8,
      } as any,
    },
    {
      userId,
      executionEnabled: true, // REAL execution - produce actual content
    }
  )
  
  // Step 4: Generate receipt
  const receipt = await generateShareableReceipt(
    `onboarding_${Date.now()}`,
    userId,
    winTask,
    completionResult.outcomeContract?.outcomeGoal || 'Task completed',
    completionResult.artifacts?.length || 0,
    calculateTimeSaved(winTask, completionResult),
    {
      howItWorked: generateHowItWorked(completionResult),
    }
  )
  
  // Step 5: Generate referral code
  const referral = await generateReferralCode(userId)
  const referralCode = referral.referralCode
  
  // Step 6: Store onboarding completion
  await supabase
    .from('identity_profiles')
    .update({
      onboarding_completed_at: new Date().toISOString(),
      first_win_completed: true,
      onboarding_task: winTask,
      onboarding_receipt_id: receipt.id,
    })
    .eq('user_id', userId)
  
  return {
    success: true,
    taskCompleted: winTask,
    receipt: {
      id: receipt.id,
      shareableUrl: receipt.shareableUrl,
      timeSaved: receipt.timeSaved,
    },
    referralCode,
    nextSteps: [
      'Share your receipt',
      'Invite friends with your referral code',
      'Try your next task',
    ],
  }
}

/**
 * Determine onboarding questions (max 2)
 */
async function determineOnboardingQuestions(
  userId: string,
  userContext: any
): Promise<Array<{ question: string; options: string[] }>> {
  // If we have enough context, skip questions
  if (userContext.name && userContext.email) {
    return []
  }
  
  // Otherwise, ask 1-2 essential questions
  const questions: Array<{ question: string; options: string[] }> = []
  
  if (!userContext.name) {
    questions.push({
      question: 'What should I call you?',
      options: [],
    })
  }
  
  if (!userContext.domain) {
    questions.push({
      question: 'What do you do? (e.g., sales, marketing, founder)',
      options: ['Sales', 'Marketing', 'Founder', 'Student', 'Other'],
    })
  }
  
  return questions.slice(0, 2) // Max 2 questions
}

/**
 * Pick a guaranteed-win task based on user context
 */
async function pickGuaranteedWinTask(
  userId: string,
  userContext: any
): Promise<string> {
  const domain = userContext.domain?.toLowerCase() || 'general'
  
  // Domain-specific guaranteed wins
  const winTasks: Record<string, string> = {
    sales: 'Write me a 30-second sales pitch for [product]',
    marketing: 'Create a 7-day social media content plan',
    founder: 'Draft a one-page business plan for [idea]',
    student: 'Create a study schedule for [subject]',
    general: 'Write me a professional email template',
  }
  
  // Fallback to general if domain not found
  return winTasks[domain] || winTasks.general
}

/**
 * Calculate time saved (in minutes)
 */
function calculateTimeSaved(
  task: string,
  completionResult: any
): number {
  // Estimate based on task complexity
  const baseTime = 30 // Base 30 minutes
  
  // Add time based on artifacts generated
  const artifactTime = (completionResult.artifacts?.length || 0) * 10
  
  // Add time based on actions completed
  const actionTime = (completionResult.nextActions?.length || 0) * 5
  
  return baseTime + artifactTime + actionTime
}

/**
 * Generate "how it worked" summary
 */
function generateHowItWorked(completionResult: any): string {
  const path = completionResult.completionPath || 'cognitive'
  const artifacts = completionResult.artifacts?.length || 0
  
  let summary = `I completed this using ${path} execution. `
  
  if (artifacts > 0) {
    summary += `Generated ${artifacts} deliverable${artifacts > 1 ? 's' : ''}. `
  }
  
  if (completionResult.nextActions && completionResult.nextActions.length > 0) {
    summary += `Next steps: ${completionResult.nextActions.slice(0, 2).join(', ')}.`
  }
  
  return summary
}
