/**
 * Real-User Feedback Fast Loop
 * 
 * Lightweight feedback hook:
 * - 👍 / 👎 per response
 * - optional "What was wrong?" (free text)
 * - stored silently
 * 
 * Weekly job clusters feedback and generates top 10 failure patterns.
 */

import { createClient } from '@/lib/supabase/server'

export interface UserFeedback {
  id: string
  userId: string
  runId: string
  message: string
  response: string
  rating: 'positive' | 'negative'
  feedbackText?: string
  createdAt: string
}

/**
 * Record user feedback
 */
export async function recordFeedback(
  userId: string,
  runId: string,
  message: string,
  response: string,
  rating: 'positive' | 'negative',
  feedbackText?: string
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('user_feedback').insert({
      user_id: userId,
      run_id: runId,
      message,
      response,
      rating,
      feedback_text: feedbackText,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to record feedback:', error)
  }
}

/**
 * Analyze feedback patterns (weekly job)
 */
export async function analyzeFeedbackPatterns(): Promise<{
  topFailurePatterns: Array<{
    pattern: string
    count: number
    examples: string[]
    recommendedFix: string
  }>
  overallSentiment: number // 0-1, 1 = all positive
}> {
  const supabase = await createClient()

  try {
    // Get all negative feedback from last 7 days
    const { data: negativeFeedback } = await supabase
      .from('user_feedback')
      .select('*')
      .eq('rating', 'negative')
      .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())

    // Get all feedback for sentiment
    const { data: allFeedback } = await supabase
      .from('user_feedback')
      .select('rating')
      .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())

    if (!negativeFeedback || negativeFeedback.length === 0) {
      return {
        topFailurePatterns: [],
        overallSentiment: 1.0,
      }
    }

    // Cluster feedback by pattern (simplified)
    const patterns = clusterFeedbackPatterns(negativeFeedback)

    // Calculate overall sentiment
    const positiveCount = allFeedback?.filter(f => f.rating === 'positive').length || 0
    const totalCount = allFeedback?.length || 1
    const overallSentiment = positiveCount / totalCount

    return {
      topFailurePatterns: patterns.slice(0, 10),
      overallSentiment,
    }
  } catch (error) {
    console.warn('Failed to analyze feedback:', error)
    return {
      topFailurePatterns: [],
      overallSentiment: 0.5,
    }
  }
}

/**
 * Cluster feedback by pattern
 */
function clusterFeedbackPatterns(feedback: any[]): Array<{
  pattern: string
  count: number
  examples: string[]
  recommendedFix: string
}> {
  const patterns: Record<string, { count: number; examples: string[] }> = {}

  for (const item of feedback) {
    const pattern = classifyFeedbackPattern(item.feedback_text || item.message)
    
    if (!patterns[pattern]) {
      patterns[pattern] = { count: 0, examples: [] }
    }
    
    patterns[pattern].count++
    if (patterns[pattern].examples.length < 3) {
      patterns[pattern].examples.push(item.message.substring(0, 100))
    }
  }

  // Convert to array and add recommendations
  return Object.entries(patterns)
    .map(([pattern, data]) => ({
      pattern,
      count: data.count,
      examples: data.examples,
      recommendedFix: getRecommendedFix(pattern),
    }))
    .sort((a, b) => b.count - a.count)
}

/**
 * Classify feedback pattern
 */
function classifyFeedbackPattern(feedbackText: string): string {
  const lower = feedbackText.toLowerCase()

  if (lower.includes('wrong') || lower.includes('incorrect')) {
    return 'wrong_answer'
  } else if (lower.includes('execut') || lower.includes('send') || lower.includes('didn\'t want')) {
    return 'unintended_execution'
  } else if (lower.includes('confus') || lower.includes('unclear') || lower.includes('didn\'t understand')) {
    return 'unclear_response'
  } else if (lower.includes('miss') || lower.includes('incomplete')) {
    return 'incomplete_response'
  } else if (lower.includes('too long') || lower.includes('verbose')) {
    return 'too_verbose'
  } else if (lower.includes('too short') || lower.includes('brief')) {
    return 'too_brief'
  } else {
    return 'other'
  }
}

/**
 * Get recommended fix for pattern
 */
function getRecommendedFix(pattern: string): string {
  const fixes: Record<string, string> = {
    wrong_answer: 'Improve router accuracy or add clarification',
    unintended_execution: 'Strengthen execution language detection',
    unclear_response: 'Improve response clarity and structure',
    incomplete_response: 'Increase completeness threshold',
    too_verbose: 'Adjust verbosity based on user preference',
    too_brief: 'Increase response length for this task type',
    other: 'Review feedback text for specific issues',
  }

  return fixes[pattern] || 'Review and address feedback'
}
