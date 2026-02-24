/**
 * PERMANENT OWNERSHIP LAYER - Anticipation Engine
 * 
 * PHASE 3: Predict future work for obligations
 */

import { createClient } from '@/lib/supabase/server'
import { getUserObligations, type Obligation } from './obligation-memory'

export interface AnticipatedWork {
  obligationId: string
  title: string
  expectedAt: Date
  urgency: 'soon' | 'upcoming' | 'future'
  status: 'already_watching' | 'will_check' | 'needs_attention'
}

/**
 * Get anticipated work for user's obligations
 */
export async function getAnticipatedWork(userId: string): Promise<AnticipatedWork[]> {
  const obligations = await getUserObligations(userId)
  const anticipated: AnticipatedWork[] = []

  for (const obligation of obligations) {
    if (!obligation.nextExpectedAt) continue

    const now = new Date()
    const daysUntil = Math.floor(
      (obligation.nextExpectedAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    )

    // Determine urgency and status based on recurrence and time until
    let urgency: 'soon' | 'upcoming' | 'future' = 'future'
    let status: 'already_watching' | 'will_check' | 'needs_attention' = 'will_check'

    if (obligation.recurrence === 'monthly') {
      if (daysUntil <= 3) {
        urgency = 'soon'
        status = 'already_watching'
      } else if (daysUntil <= 7) {
        urgency = 'upcoming'
        status = 'already_watching'
      } else {
        urgency = 'future'
        status = 'will_check'
      }
    } else if (obligation.recurrence === 'yearly') {
      if (daysUntil <= 14) {
        urgency = 'soon'
        status = 'already_watching'
      } else if (daysUntil <= 30) {
        urgency = 'upcoming'
        status = 'already_watching'
      } else {
        urgency = 'future'
        status = 'will_check'
      }
    } else if (obligation.recurrence === 'irregular') {
      // For irregular, monitor for signals
      status = 'already_watching'
      urgency = daysUntil <= 7 ? 'soon' : 'upcoming'
    }

    anticipated.push({
      obligationId: obligation.id,
      title: obligation.title,
      expectedAt: obligation.nextExpectedAt,
      urgency,
      status,
    })
  }

  return anticipated.sort((a, b) => a.expectedAt.getTime() - b.expectedAt.getTime())
}

/**
 * Check if obligation is approaching and update status
 */
export async function checkApproachingObligations(userId: string): Promise<void> {
  const supabase = await createClient()
  const obligations = await getUserObligations(userId)
  const now = new Date()

  for (const obligation of obligations) {
    if (!obligation.nextExpectedAt) continue

    const daysUntil = Math.floor(
      (obligation.nextExpectedAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    )

    // If obligation is approaching (within threshold), ensure it's being watched
    const threshold = obligation.recurrence === 'monthly' ? 7 : obligation.recurrence === 'yearly' ? 30 : 14

    if (daysUntil <= threshold && daysUntil >= 0) {
      // Check if responsibility exists and is active
      const { data: responsibility } = await supabase
        .from('responsibilities')
        .select('id, state')
        .eq('goal_id', obligation.goalId || '')
        .single()

      if (!responsibility || responsibility.state !== 'running') {
        // Create or reactivate responsibility to watch this obligation
        // This would trigger the guard creation flow
      }
    }
  }
}
