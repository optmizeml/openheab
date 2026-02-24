/**
 * INITIATIVE ENGINE - Personal Pattern Learning
 * 
 * PHASE 5: Learn user behaviors to increase initiative confidence
 */

import { createClient } from '@/lib/supabase/server'

export type PatternType = 
  | 'always_cancels_trials'
  | 'always_downloads_invoices'
  | 'always_disputes_charges'
  | 'always_reviews_price_changes'

export interface PersonalPattern {
  id: string
  userId: string
  patternType: PatternType
  confidence: number // 0-1
  occurrenceCount: number
  lastObservedAt?: Date
}

/**
 * Observe a user action and update pattern learning
 */
export async function observeAction(
  userId: string,
  actionType: string,
  domain?: string
): Promise<void> {
  const patternType = inferPatternType(actionType)
  
  if (!patternType) {
    return // Not a trackable pattern
  }

  const supabase = await createClient()

  // Get or create pattern
  const { data: existing } = await supabase
    .from('personal_patterns')
    .select('*')
    .eq('user_id', userId)
    .eq('pattern_type', patternType)
    .single()

  if (existing) {
    // Update existing pattern
    const newConfidence = calculateConfidence(existing.confidence, existing.occurrence_count + 1)
    
    await supabase
      .from('personal_patterns')
      .update({
        confidence: newConfidence,
        occurrence_count: existing.occurrence_count + 1,
        last_observed_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
  } else {
    // Create new pattern
    await supabase
      .from('personal_patterns')
      .insert({
        user_id: userId,
        pattern_type: patternType,
        confidence: 0.5, // Initial confidence
        occurrence_count: 1,
        last_observed_at: new Date().toISOString(),
      })
  }
}

/**
 * Get user's personal patterns
 */
export async function getUserPatterns(userId: string): Promise<PersonalPattern[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('personal_patterns')
    .select('*')
    .eq('user_id', userId)

  if (error || !data) {
    return []
  }

  return data.map(mapToPersonalPattern)
}

/**
 * Check if user has a pattern that suggests auto-execution confidence
 */
export async function getPatternConfidenceBoost(
  userId: string,
  candidateType: string
): Promise<number> {
  const patternType = inferPatternType(candidateType)
  
  if (!patternType) {
    return 0
  }

  const patterns = await getUserPatterns(userId)
  const pattern = patterns.find(p => p.patternType === patternType)

  if (!pattern) {
    return 0
  }

  // Return confidence boost (0-0.2 max)
  // If pattern confidence is high and occurrence count is significant, boost initiative confidence
  if (pattern.confidence >= 0.7 && pattern.occurrenceCount >= 3) {
    return Math.min(pattern.confidence * 0.2, 0.2)
  }

  return 0
}

// Helper functions

function inferPatternType(actionType: string): PatternType | null {
  const type = actionType.toLowerCase()
  
  if (type.includes('cancel') && (type.includes('trial') || type.includes('subscription'))) {
    return 'always_cancels_trials'
  }
  if (type.includes('download') && (type.includes('invoice') || type.includes('receipt'))) {
    return 'always_downloads_invoices'
  }
  if (type.includes('dispute') || type.includes('refund') || type.includes('chargeback')) {
    return 'always_disputes_charges'
  }
  if (type.includes('review') && (type.includes('price') || type.includes('subscription'))) {
    return 'always_reviews_price_changes'
  }
  
  return null
}

function calculateConfidence(currentConfidence: number, occurrenceCount: number): number {
  // Increase confidence with each occurrence, but with diminishing returns
  // Formula: confidence = 0.5 + (0.5 * (1 - 1 / (occurrenceCount + 1)))
  // This asymptotically approaches 1.0 as occurrence count increases
  const baseConfidence = 0.5
  const maxBoost = 0.5
  const boost = maxBoost * (1 - 1 / (occurrenceCount + 1))
  
  return Math.min(baseConfidence + boost, 0.95) // Cap at 0.95
}

function mapToPersonalPattern(row: any): PersonalPattern {
  return {
    id: row.id,
    userId: row.user_id,
    patternType: row.pattern_type,
    confidence: parseFloat(row.confidence),
    occurrenceCount: row.occurrence_count,
    lastObservedAt: row.last_observed_at ? new Date(row.last_observed_at) : undefined,
  }
}
