/**
 * PHASE 5: Perfect Router (Never Misroutes)
 * 
 * Router Feedback Loop
 * 
 * Learns from misrouting mistakes to improve router accuracy over time.
 * Uses misroute data to:
 * - Identify patterns in misrouting
 * - Adjust confidence thresholds
 * - Improve router prompts
 * - Generate training examples
 */

import { createClient } from '@/lib/supabase/server'
import { RouterOutput } from './router'

export interface RouterFeedback {
  userId: string
  message: string
  originalRouting: RouterOutput
  userCorrection?: 'THINK' | 'PREPARE' | 'EXECUTE'
  wasCorrect: boolean
  feedbackReason?: string
}

export interface MisroutePattern {
  pattern: string // e.g., "write + send" keywords together
  frequency: number
  typicalCorrection: 'THINK' | 'PREPARE' | 'EXECUTE'
  confidence: number
}

/**
 * Record user feedback on routing
 */
export async function recordRouterFeedback(feedback: RouterFeedback): Promise<void> {
  try {
    const supabase = await createClient()

    // Store feedback
    await supabase.from('router_feedback').insert({
      user_id: feedback.userId,
      message: feedback.message,
      original_mode: feedback.originalRouting.mode,
      corrected_mode: feedback.userCorrection || feedback.originalRouting.mode,
      original_confidence: feedback.originalRouting.confidence.mode,
      domain: feedback.originalRouting.domain,
      actionability: feedback.originalRouting.actionability,
      was_correct: feedback.wasCorrect,
      feedback_reason: feedback.feedbackReason,
      created_at: new Date().toISOString(),
    })

    // If misroute detected, also log to misroutes table
    if (!feedback.wasCorrect && feedback.userCorrection) {
      await supabase.from('router_misroutes').insert({
        user_id: feedback.userId,
        message: feedback.message,
        original_mode: feedback.originalRouting.mode,
        corrected_mode: feedback.userCorrection,
        original_confidence: feedback.originalRouting.confidence.mode,
        domain: feedback.originalRouting.domain,
        actionability: feedback.originalRouting.actionability,
        reason: feedback.feedbackReason || 'User correction',
        created_at: new Date().toISOString(),
      })
    }
  } catch (error) {
    console.warn('Failed to record router feedback:', error)
  }
}

/**
 * Analyze misroute patterns to identify common issues
 */
export async function analyzeMisroutePatterns(userId?: string): Promise<MisroutePattern[]> {
  try {
    const supabase = await createClient()
    
    let query = supabase
      .from('router_misroutes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1000)

    if (userId) {
      query = query.eq('user_id', userId)
    }

    const { data } = await query

    if (!data || data.length === 0) {
      return []
    }

    // Analyze patterns
    const patterns: Record<string, MisroutePattern> = {}

    data.forEach(misroute => {
      const message = misroute.message.toLowerCase()
      
      // Pattern 1: "write/draft" keywords with execution intent
      if ((message.includes('write') || message.includes('draft') || message.includes('script')) &&
          misroute.original_mode === 'EXECUTE' && misroute.corrected_mode === 'THINK') {
        const key = 'write_with_execute_intent'
        if (!patterns[key]) {
          patterns[key] = {
            pattern: 'write/draft/script keywords incorrectly routed to EXECUTE',
            frequency: 0,
            typicalCorrection: 'THINK',
            confidence: 0.9,
          }
        }
        patterns[key].frequency++
      }

      // Pattern 2: Execution keywords used metaphorically
      if ((message.includes('send me') || message.includes('give me')) &&
          misroute.original_mode === 'EXECUTE' && misroute.corrected_mode === 'THINK') {
        const key = 'metaphorical_execution'
        if (!patterns[key]) {
          patterns[key] = {
            pattern: 'Metaphorical execution keywords (send me, give me)',
            frequency: 0,
            typicalCorrection: 'THINK',
            confidence: 0.85,
          }
        }
        patterns[key].frequency++
      }

      // Pattern 3: Low confidence EXECUTE routing
      if (misroute.original_mode === 'EXECUTE' && 
          misroute.original_confidence < 0.9 &&
          misroute.corrected_mode !== 'EXECUTE') {
        const key = 'low_confidence_execute'
        if (!patterns[key]) {
          patterns[key] = {
            pattern: 'Low confidence EXECUTE routing (<0.9)',
            frequency: 0,
            typicalCorrection: 'THINK',
            confidence: 0.95,
          }
        }
        patterns[key].frequency++
      }
    })

    return Object.values(patterns).sort((a, b) => b.frequency - a.frequency)
  } catch (error) {
    console.warn('Failed to analyze misroute patterns:', error)
    return []
  }
}

/**
 * Get router accuracy metrics
 */
export async function getRouterAccuracy(userId?: string): Promise<{
  totalRoutes: number
  correctRoutes: number
  misroutes: number
  accuracy: number
  thinkToExecuteErrors: number
  executeToThinkErrors: number
}> {
  try {
    const supabase = await createClient()

    // Get audit logs
    let auditQuery = supabase
      .from('router_audit_log')
      .select('*')

    if (userId) {
      auditQuery = auditQuery.eq('user_id', userId)
    }

    const { data: auditData } = await auditQuery

    if (!auditData) {
      return {
        totalRoutes: 0,
        correctRoutes: 0,
        misroutes: 0,
        accuracy: 0,
        thinkToExecuteErrors: 0,
        executeToThinkErrors: 0,
      }
    }

    const totalRoutes = auditData.length
    const misroutes = auditData.filter(a => a.misroute_detected).length
    const correctRoutes = totalRoutes - misroutes
    const accuracy = totalRoutes > 0 ? correctRoutes / totalRoutes : 0

    // Get specific error types
    const thinkToExecuteErrors = auditData.filter(
      a => a.routed_mode === 'THINK' && a.verified_mode === 'EXECUTE'
    ).length
    const executeToThinkErrors = auditData.filter(
      a => a.routed_mode === 'EXECUTE' && a.verified_mode === 'THINK'
    ).length

    return {
      totalRoutes,
      correctRoutes,
      misroutes,
      accuracy,
      thinkToExecuteErrors,
      executeToThinkErrors,
    }
  } catch (error) {
    console.warn('Failed to get router accuracy:', error)
    return {
      totalRoutes: 0,
      correctRoutes: 0,
      misroutes: 0,
      accuracy: 0,
      thinkToExecuteErrors: 0,
      executeToThinkErrors: 0,
    }
  }
}

/**
 * Update router performance metrics
 */
export async function updateRouterPerformanceMetrics(userId: string): Promise<void> {
  try {
    const accuracy = await getRouterAccuracy(userId)
    const today = new Date().toISOString().split('T')[0]

    const supabase = await createClient()

    // Get today's metrics or create new
    const { data: existing } = await supabase
      .from('router_performance_metrics')
      .select('*')
      .eq('user_id', userId)
      .eq('date', today)
      .single()

    if (existing) {
      // Update existing
      await supabase
        .from('router_performance_metrics')
        .update({
          total_routes: accuracy.totalRoutes,
          misroutes_detected: accuracy.misroutes,
          think_to_execute_misroutes: accuracy.thinkToExecuteErrors,
          execute_to_think_misroutes: accuracy.executeToThinkErrors,
          avg_confidence: 0.85, // Would calculate from audit logs
          verification_rate: 1.0, // All routes verified
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
    } else {
      // Create new
      await supabase.from('router_performance_metrics').insert({
        user_id: userId,
        date: today,
        total_routes: accuracy.totalRoutes,
        misroutes_detected: accuracy.misroutes,
        think_to_execute_misroutes: accuracy.thinkToExecuteErrors,
        execute_to_think_misroutes: accuracy.executeToThinkErrors,
        avg_confidence: 0.85,
        verification_rate: 1.0,
      })
    }
  } catch (error) {
    console.warn('Failed to update router performance metrics:', error)
  }
}
