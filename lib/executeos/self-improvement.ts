/**
 * Self-Improvement Loop
 * 
 * - User feedback (👍👎)
 * - Error classification
 * - Rule generation from mistakes
 * - Weekly eval re-runs
 * - Automatic threshold tuning
 * - Never repeat same mistake twice
 */

import { createClient } from '@/lib/supabase/server'

export interface UserFeedback {
  messageId: string
  userId: string
  feedback: 'positive' | 'negative'
  reason?: string
  timestamp: string
}

export interface LearnedRule {
  id: string
  userId?: string // null = global rule
  pattern: string
  correction: string
  errorType: string
  confidence: number
  createdAt: string
}

/**
 * Record user feedback
 */
export async function recordFeedback(
  messageId: string,
  userId: string,
  feedback: 'positive' | 'negative',
  reason?: string
): Promise<void> {
  const supabase = await createClient()
  
  const { error } = await supabase.from('user_feedback').insert({
    id: `feedback_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    message_id: messageId,
    user_id: userId,
    feedback,
    reason,
    created_at: new Date().toISOString(),
  })
  
  if (error) {
    console.error('Failed to record feedback:', error)
    throw error
  }
}

/**
 * Classify error and generate rule
 */
export async function learnFromError(
  error: {
    type: string
    message: string
    context: any
  },
  userId: string
): Promise<LearnedRule | null> {
  // TODO: Implement error classification and rule generation
  // For now, return null
  
  return null
}

/**
 * Apply learned rules to routing
 */
export async function applyLearnedRules(
  message: string,
  userId: string
): Promise<Array<{ rule: LearnedRule; applied: boolean }>> {
  const supabase = await createClient()
  
  // Get user-specific and global rules
  const { data: rules, error } = await supabase
    .from('learned_rules')
    .select('*')
    .or(`user_id.eq.${userId},user_id.is.null`)
    .order('confidence', { ascending: false })
  
  if (error) {
    console.error('Failed to fetch learned rules:', error)
    return []
  }
  
  if (!rules || rules.length === 0) {
    return []
  }
  
  // Apply rules with simple pattern matching
  const messageLower = message.toLowerCase()
  return rules.map(rule => {
    // Simple pattern matching (can be enhanced with regex or LLM)
    const patternLower = rule.pattern.toLowerCase()
    const applied = messageLower.includes(patternLower) || 
                    patternLower.split(' ').some((word: string) => messageLower.includes(word))
    
    // Update application count if applied
    if (applied) {
      supabase
        .from('learned_rules')
        .update({
          last_applied_at: new Date().toISOString(),
          application_count: (rule.application_count || 0) + 1,
        })
        .eq('id', rule.id)
        .then(() => {}) // Fire and forget
    }
    
    return {
      rule: rule as LearnedRule,
      applied,
    }
  })
}

/**
 * Weekly evaluation re-run
 */
export async function runWeeklyEvaluation(): Promise<{
  accuracy: number
  improvements: string[]
  newRules: number
}> {
  // TODO: Re-run eval suite and generate report
  return {
    accuracy: 0,
    improvements: [],
    newRules: 0,
  }
}
