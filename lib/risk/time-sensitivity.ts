/**
 * PHASE 4: Time Sensitivity
 * 
 * If upcoming billing date detected, show "Next charge in X days"
 * Creates urgency without pressure
 */

import { createClient } from '@/lib/supabase/server'
import { getUnresolvedRiskSignals } from './passive-scan'

export interface TimeSensitiveRisk {
  riskSignalId: string
  type: 'trial_ending' | 'recurring_charge'
  daysUntilCharge: number
  description: string
}

/**
 * Get time-sensitive risks (upcoming charges)
 */
export async function getTimeSensitiveRisks(userId: string): Promise<TimeSensitiveRisk[]> {
  const signals = await getUnresolvedRiskSignals(userId)
  const timeSensitive: TimeSensitiveRisk[] = []
  
  const now = new Date()
  
  for (const signal of signals) {
    if (signal.type === 'trial_ending' || signal.type === 'recurring_charge') {
      // Extract billing date from metadata if available
      const metadata = signal.metadata || {}
      const billingDateStr = metadata.billingDate || metadata.nextChargeDate
      
      if (billingDateStr) {
        const billingDate = new Date(String(billingDateStr))
        const daysUntil = Math.ceil((billingDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        
        if (daysUntil >= 0 && daysUntil <= 30) {
          timeSensitive.push({
            riskSignalId: signal.id,
            type: signal.type,
            daysUntilCharge: daysUntil,
            description: signal.description,
          })
        }
      } else {
        // For trial_ending, estimate 7 days from detection if no date available
        if (signal.type === 'trial_ending') {
          const detectedAt = new Date(signal.detectedAt)
          const estimatedBillingDate = new Date(detectedAt.getTime() + 7 * 24 * 60 * 60 * 1000)
          const daysUntil = Math.ceil((estimatedBillingDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          
          if (daysUntil >= 0 && daysUntil <= 30) {
            timeSensitive.push({
              riskSignalId: signal.id,
              type: signal.type,
              daysUntilCharge: daysUntil,
              description: signal.description,
            })
          }
        }
      }
    }
  }
  
  // Sort by days until charge (soonest first)
  return timeSensitive.sort((a, b) => a.daysUntilCharge - b.daysUntilCharge)
}
