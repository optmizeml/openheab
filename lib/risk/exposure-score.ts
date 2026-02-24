/**
 * PHASE 2: Exposure Score
 * 
 * Calculate exposure level (low/medium/high) based on:
 * - number of recurring payments
 * - trial expirations
 * - recent price changes
 */

import { createClient } from '@/lib/supabase/server'
import { getUnresolvedRiskSignals } from './passive-scan'

export type ExposureLevel = 'low' | 'medium' | 'high'

export interface ExposureScore {
  level: ExposureLevel
  score: number // 0-100
  factors: {
    recurringPayments: number
    trialExpirations: number
    priceIncreases: number
    unusedSubscriptions: number
  }
}

/**
 * Calculate exposure score for a user
 */
export async function calculateExposureScore(userId: string): Promise<ExposureScore> {
  const supabase = await createClient()
  
  // Get unresolved risk signals
  const signals = await getUnresolvedRiskSignals(userId)
  
  // Count by type
  const factors = {
    recurringPayments: signals.filter(s => s.type === 'recurring_charge').length,
    trialExpirations: signals.filter(s => s.type === 'trial_ending').length,
    priceIncreases: signals.filter(s => s.type === 'price_increase').length,
    unusedSubscriptions: signals.filter(s => s.type === 'unused_subscription').length,
  }
  
  // Calculate score (weighted)
  // Recurring charges: 30 points each (max 60)
  // Trial endings: 25 points each (max 50)
  // Price increases: 20 points each (max 40)
  // Unused subscriptions: 15 points each (max 30)
  const recurringScore = Math.min(factors.recurringPayments * 30, 60)
  const trialScore = Math.min(factors.trialExpirations * 25, 50)
  const priceScore = Math.min(factors.priceIncreases * 20, 40)
  const unusedScore = Math.min(factors.unusedSubscriptions * 15, 30)
  
  const totalScore = recurringScore + trialScore + priceScore + unusedScore
  
  // Determine level
  let level: ExposureLevel = 'low'
  if (totalScore >= 60) {
    level = 'high'
  } else if (totalScore >= 30) {
    level = 'medium'
  }
  
  return {
    level,
    score: Math.min(totalScore, 100),
    factors,
  }
}
