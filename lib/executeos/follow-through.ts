/**
 * Follow-Through Loop
 * 
 * No abandoned tasks. System checks back on user-verifiable and third-party-verifiable tasks.
 */

import { createClient } from '@/lib/supabase/server'
import { OutcomeContract, CompletionMethod } from './outcome-contracts'

export interface FollowThroughCheck {
  runId: string
  outcomeContract: OutcomeContract
  lastCheck?: string
  nextCheck?: string
  status: 'pending' | 'completed' | 'not_yet' | 'change_approach'
  userResponse?: string
}

/**
 * Schedule follow-through check for user-verifiable or third-party-verifiable tasks
 */
export async function scheduleFollowThrough(
  runId: string,
  outcomeContract: OutcomeContract,
  hoursUntilCheck: number = 24
): Promise<void> {
  // Only schedule for user-verifiable or third-party-verifiable
  if (
    outcomeContract.completionMethod !== 'user_verifiable' &&
    outcomeContract.completionMethod !== 'third_party_verifiable'
  ) {
    return
  }

  const supabase = await createClient()
  const nextCheck = new Date()
  nextCheck.setHours(nextCheck.getHours() + hoursUntilCheck)

  try {
    const { data: run } = await supabase
      .from('execution_runs')
      .select('metadata')
      .eq('id', runId)
      .single()

    const metadata = run?.metadata || {}
    metadata.followThrough = {
      scheduled: true,
      nextCheck: nextCheck.toISOString(),
      completionMethod: outcomeContract.completionMethod,
    }

    await supabase
      .from('execution_runs')
      .update({ metadata })
      .eq('id', runId)
  } catch (error) {
    console.warn('Failed to schedule follow-through:', error)
  }
}

/**
 * Check if follow-through is needed and send ping
 */
export async function checkFollowThrough(
  runId: string
): Promise<{
  needsCheck: boolean
  message?: string
}> {
  const supabase = await createClient()

  try {
    const { data: run } = await supabase
      .from('execution_runs')
      .select('metadata, user_id')
      .eq('id', runId)
      .single()

    if (!run) {
      return { needsCheck: false }
    }

    const metadata = run.metadata || {}
    const followThrough = metadata.followThrough

    if (!followThrough || !followThrough.scheduled) {
      return { needsCheck: false }
    }

    // Check if it's time
    const now = new Date()
    const nextCheck = new Date(followThrough.nextCheck)

    if (now < nextCheck) {
      return { needsCheck: false }
    }

    // Check if already responded
    if (followThrough.status && followThrough.status !== 'pending') {
      return { needsCheck: false }
    }

    // Check if already checked today (max 1 per day)
    const lastCheck = followThrough.lastCheck
    if (lastCheck) {
      const lastCheckDate = new Date(lastCheck)
      const today = new Date()
      if (
        lastCheckDate.getDate() === today.getDate() &&
        lastCheckDate.getMonth() === today.getMonth() &&
        lastCheckDate.getFullYear() === today.getFullYear()
      ) {
        return { needsCheck: false }
      }
    }

    // Generate follow-through message
    const outcomeContract = metadata.outcomeContract as OutcomeContract
    const message = generateFollowThroughMessage(outcomeContract)

    // Update last check time
    metadata.followThrough.lastCheck = now.toISOString()
    await supabase
      .from('execution_runs')
      .update({ metadata })
      .eq('id', runId)

    return {
      needsCheck: true,
      message,
    }
  } catch (error) {
    console.warn('Failed to check follow-through:', error)
    return { needsCheck: false }
  }
}

/**
 * Record user response to follow-through
 */
export async function recordFollowThroughResponse(
  runId: string,
  response: 'completed' | 'not_yet' | 'change_approach'
): Promise<void> {
  const supabase = await createClient()

  try {
    const { data: run } = await supabase
      .from('execution_runs')
      .select('metadata')
      .eq('id', runId)
      .single()

    const metadata = run?.metadata || {}
    if (metadata.followThrough) {
      metadata.followThrough.status = response
      metadata.followThrough.userResponse = new Date().toISOString()

      // If completed, mark outcome contract as satisfied
      if (response === 'completed') {
        metadata.outcomeContract = {
          ...metadata.outcomeContract,
          satisfied: true,
        }
      }

      await supabase
        .from('execution_runs')
        .update({ metadata })
        .eq('id', runId)
    }
  } catch (error) {
    console.warn('Failed to record follow-through response:', error)
  }
}

function generateFollowThroughMessage(outcomeContract: OutcomeContract): string {
  const goal = outcomeContract.outcomeGoal

  return `Did this get done? "${goal}"

You can:
• Tap "Yes, done" if completed
• Tap "Not yet" if still working on it
• Tap "Change approach" if you need a different solution`
}

/**
 * Process all pending follow-through checks
 * This should be called periodically (e.g., via cron or scheduled job)
 */
export async function processPendingFollowThroughs(): Promise<void> {
  const supabase = await createClient()

  try {
    // Find all runs with pending follow-through
    const { data: runs } = await supabase
      .from('execution_runs')
      .select('id, metadata')
      .not('metadata->followThrough', 'is', null)

    if (!runs) {
      return
    }

    for (const run of runs) {
      const check = await checkFollowThrough(run.id)
      if (check.needsCheck && check.message) {
        // In production, this would send a notification or message
        // For now, we just log it
        console.log(`Follow-through needed for run ${run.id}: ${check.message}`)
      }
    }
  } catch (error) {
    console.warn('Failed to process pending follow-throughs:', error)
  }
}
