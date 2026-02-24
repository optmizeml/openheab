/**
 * OPERATIONAL EXPECTATION ENGINE — Accuracy Calculation
 * Computes reliability scores and safe_to_prepare flags.
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Get organization expectation accuracy.
 */
export async function getOrganizationAccuracy(organizationId: string): Promise<{
  rolling_accuracy: number
  last_7d: number
  last_30d: number
  reliability_score: number
}> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('organization_expectation_accuracy')
    .select('rolling_accuracy, last_7d, last_30d')
    .eq('organization_id', organizationId)
    .single()
  
  if (!data) {
    return {
      rolling_accuracy: 1.0,
      last_7d: 1.0,
      last_30d: 1.0,
      reliability_score: 1.0,
    }
  }
  
  const acc = data as any
  // Reliability score is weighted average
  const reliabilityScore = (acc.rolling_accuracy * 0.5 + acc.last_7d * 0.3 + acc.last_30d * 0.2)
  
  return {
    rolling_accuracy: parseFloat(acc.rolling_accuracy ?? 1.0),
    last_7d: parseFloat(acc.last_7d ?? 1.0),
    last_30d: parseFloat(acc.last_30d ?? 1.0),
    reliability_score: reliabilityScore,
  }
}

/**
 * Check if safe_to_prepare for an organization.
 * safe_to_prepare = true when:
 * - confidence > 0.9
 * - org_accuracy > 0.97
 */
export async function isSafeToPrepare(params: {
  organizationId: string
  confidence: number
}): Promise<boolean> {
  if (params.confidence <= 0.9) {
    return false
  }
  
  const accuracy = await getOrganizationAccuracy(params.organizationId)
  
  return accuracy.rolling_accuracy > 0.97 && accuracy.last_7d > 0.97
}

/**
 * Calculate preparation window (seconds until expected change).
 */
export function calculatePreparationWindow(expectedAt: string): number {
  const expected = new Date(expectedAt).getTime()
  const now = Date.now()
  const seconds = Math.floor((expected - now) / 1000)
  return Math.max(0, seconds)
}
