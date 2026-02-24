/**
 * PHASE 9: Knowledge Decay
 * 
 * If behavior stops working, confidence decays
 * System stops trusting stale knowledge
 */

import { createClient } from '@/lib/supabase/server'

const DECAY_THRESHOLD_DAYS = 90 // Knowledge older than 90 days starts decaying
const DECAY_RATE = 0.1 // 10% decay per 30 days after threshold

/**
 * Apply knowledge decay to stale patterns
 */
export async function applyKnowledgeDecay(): Promise<void> {
  const supabase = await createClient()
  
  // Get patterns that haven't been verified recently
  const thresholdDate = new Date()
  thresholdDate.setDate(thresholdDate.getDate() - DECAY_THRESHOLD_DAYS)
  
  const { data: stalePatterns } = await supabase
    .from('pattern_library')
    .select('*')
    .lt('last_verified_at', thresholdDate.toISOString())
  
  if (!stalePatterns || stalePatterns.length === 0) {
    return
  }
  
  for (const pattern of stalePatterns) {
    const lastVerified = new Date(pattern.last_verified_at)
    const daysSinceVerification = Math.floor(
      (Date.now() - lastVerified.getTime()) / (1000 * 60 * 60 * 24)
    )
    
    if (daysSinceVerification > DECAY_THRESHOLD_DAYS) {
      const decayPeriods = Math.floor((daysSinceVerification - DECAY_THRESHOLD_DAYS) / 30)
      const decayFactor = Math.pow(1 - DECAY_RATE, decayPeriods)
      
      const currentConfidence = parseFloat(pattern.confidence_score || '0.5')
      const decayedConfidence = Math.max(0.1, currentConfidence * decayFactor) // Min 0.1
      
      await supabase
        .from('pattern_library')
        .update({
          confidence_score: decayedConfidence,
          updated_at: new Date().toISOString(),
        })
        .eq('id', pattern.id)
    }
  }
  
  // Also decay site interaction patterns
  const { data: staleInteractions } = await supabase
    .from('site_interaction_patterns')
    .select('*')
    .lt('last_verified_at', thresholdDate.toISOString())
  
  if (staleInteractions) {
    for (const interaction of staleInteractions) {
      const lastVerified = new Date(interaction.last_verified_at)
      const daysSinceVerification = Math.floor(
        (Date.now() - lastVerified.getTime()) / (1000 * 60 * 60 * 24)
      )
      
      if (daysSinceVerification > DECAY_THRESHOLD_DAYS) {
        const decayPeriods = Math.floor((daysSinceVerification - DECAY_THRESHOLD_DAYS) / 30)
        const decayFactor = Math.pow(1 - DECAY_RATE, decayPeriods)
        
        const currentConfidence = parseFloat(interaction.confidence_score || '0.5')
        const decayedConfidence = Math.max(0.1, currentConfidence * decayFactor)
        
        await supabase
          .from('site_interaction_patterns')
          .update({
            confidence_score: decayedConfidence,
            updated_at: new Date().toISOString(),
          })
          .eq('id', interaction.id)
      }
    }
  }
}

/**
 * Check if knowledge is stale
 */
export async function isKnowledgeStale(
  patternId: string,
  type: 'pattern' | 'interaction'
): Promise<boolean> {
  const supabase = await createClient()
  const table = type === 'pattern' ? 'pattern_library' : 'site_interaction_patterns'
  
  const { data } = await supabase
    .from(table)
    .select('last_verified_at, confidence_score')
    .eq('id', patternId)
    .single()
  
  if (!data) {
    return true
  }
  
  const lastVerified = new Date(data.last_verified_at)
  const daysSinceVerification = Math.floor(
    (Date.now() - lastVerified.getTime()) / (1000 * 60 * 60 * 24)
  )
  
  const confidence = parseFloat(data.confidence_score || '0.5')
  
  // Knowledge is stale if:
  // - Older than threshold AND
  // - Low confidence (< 0.3)
  return daysSinceVerification > DECAY_THRESHOLD_DAYS && confidence < 0.3
}
