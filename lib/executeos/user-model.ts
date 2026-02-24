/**
 * Adaptive User Model
 * 
 * PHASE 2 — ADAPTIVE USER MODEL
 * 
 * Implements a rolling user capability model that tracks:
 * - verbosity preference (concise, medium, detailed)
 * - risk tolerance (low, medium, high)
 * - correction frequency (how often user corrects)
 * - decisiveness (how quickly user makes decisions)
 * 
 * Uses this to adapt:
 * - explanations (verbosity)
 * - clarifiers (frequency and depth)
 * - execution aggressiveness (risk tolerance)
 * - initiative level (decisiveness)
 */

import { createClient } from '@/lib/supabase/server'
import { IntelligenceMode } from './intelligence-modes'
import { RouterOutput } from './router'

export type VerbosityPreference = 'low' | 'medium' | 'high'
export type RiskTolerance = 'low' | 'medium' | 'high'
export type DecisivenessLevel = 'low' | 'medium' | 'high'

export interface UserCapabilityModel {
  userId: string
  // Verbosity: how much detail user prefers
  verbosityPreference: VerbosityPreference
  verbosityConfidence: number // 0-1, how confident we are in this preference
  
  // Risk tolerance: how comfortable user is with risky actions
  riskTolerance: RiskTolerance
  riskToleranceConfidence: number // 0-1
  
  // Correction frequency: how often user corrects (higher = more corrections)
  correctionFrequency: number // 0-1, where 1 = very frequent corrections
  correctionFrequencyConfidence: number // 0-1
  
  // Decisiveness: how quickly user makes decisions (higher = more decisive)
  decisiveness: DecisivenessLevel
  decisivenessConfidence: number // 0-1
  
  // Derived metrics
  averageResponseTime?: number // seconds, how long user takes to respond
  averageCorrectionDelay?: number // seconds, how long before user corrects
  
  // Metadata
  interactionCount: number
  lastUpdated: string
}

export interface AdaptiveBehavior {
  // Explanation adaptation
  explanationLength: 'short' | 'medium' | 'long'
  explanationDetail: 'minimal' | 'moderate' | 'comprehensive'
  
  // Clarifier adaptation
  clarificationFrequency: 'low' | 'medium' | 'high'
  clarificationDepth: 'surface' | 'moderate' | 'deep'
  
  // Execution adaptation
  executionAggressiveness: 'conservative' | 'balanced' | 'aggressive'
  autoApprovalThreshold: number // 0-1, when to auto-approve
  
  // Initiative adaptation
  initiativeLevel: 'reactive' | 'balanced' | 'proactive'
  suggestionFrequency: 'low' | 'medium' | 'high'
}

/**
 * Get user capability model (with defaults for new users)
 */
export async function getUserModel(userId: string): Promise<UserCapabilityModel> {
  const supabase = await createClient()

  try {
    const { data, error } = await supabase
      .from('user_capability_model')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (error || !data) {
      return getDefaultUserModel(userId)
    }

    return {
      userId: data.user_id,
      verbosityPreference: data.verbosity_preference || 'medium',
      verbosityConfidence: data.verbosity_confidence || 0.5,
      riskTolerance: data.risk_tolerance || 'medium',
      riskToleranceConfidence: data.risk_tolerance_confidence || 0.5,
      correctionFrequency: data.correction_frequency || 0.1,
      correctionFrequencyConfidence: data.correction_frequency_confidence || 0.5,
      decisiveness: data.decisiveness || 'medium',
      decisivenessConfidence: data.decisiveness_confidence || 0.5,
      averageResponseTime: data.average_response_time,
      averageCorrectionDelay: data.average_correction_delay,
      interactionCount: data.interaction_count || 0,
      lastUpdated: data.updated_at,
    }
  } catch (error) {
    console.warn('Failed to get user model:', error)
    return getDefaultUserModel(userId)
  }
}

/**
 * Get default user model for new users
 */
function getDefaultUserModel(userId: string): UserCapabilityModel {
  return {
    userId,
    verbosityPreference: 'medium',
    verbosityConfidence: 0.3, // Low confidence initially
    riskTolerance: 'medium',
    riskToleranceConfidence: 0.3,
    correctionFrequency: 0.1, // Assume 10% correction rate
    correctionFrequencyConfidence: 0.3,
    decisiveness: 'medium',
    decisivenessConfidence: 0.3,
    interactionCount: 0,
    lastUpdated: new Date().toISOString(),
  }
}

/**
 * Update user model based on interaction
 */
export async function updateUserModel(
  userId: string,
  event: {
    type: 'response_time' | 'correction' | 'acceptance' | 'clarification_request' | 'execution_approval' | 'risk_action'
    value?: number // For response_time, correction_delay, etc.
    metadata?: Record<string, any>
  }
): Promise<void> {
  const supabase = await createClient()
  const model = await getUserModel(userId)

  // Update based on event type
  let updates: Partial<UserCapabilityModel> = {}

  switch (event.type) {
    case 'response_time':
      // Update decisiveness based on response time
      if (event.value !== undefined) {
        const avgResponseTime = model.averageResponseTime || event.value
        const newAvgResponseTime = avgResponseTime * 0.8 + event.value * 0.2 // Moving average
        
        updates.averageResponseTime = newAvgResponseTime
        
        // Faster response = higher decisiveness
        if (newAvgResponseTime < 5) {
          updates.decisiveness = 'high'
          updates.decisivenessConfidence = Math.min(1.0, model.decisivenessConfidence + 0.1)
        } else if (newAvgResponseTime > 30) {
          updates.decisiveness = 'low'
          updates.decisivenessConfidence = Math.min(1.0, model.decisivenessConfidence + 0.1)
        }
      }
      break

    case 'correction':
      // Update correction frequency
      const newCorrectionFreq = model.correctionFrequency * 0.9 + 1.0 * 0.1 // Increase
      updates.correctionFrequency = Math.min(1.0, newCorrectionFreq)
      updates.correctionFrequencyConfidence = Math.min(1.0, model.correctionFrequencyConfidence + 0.15)
      
      // Update correction delay if provided
      if (event.value !== undefined) {
        const avgDelay = model.averageCorrectionDelay || event.value
        updates.averageCorrectionDelay = avgDelay * 0.8 + event.value * 0.2
      }
      break

    case 'acceptance':
      // Decrease correction frequency (user accepted without correction)
      updates.correctionFrequency = Math.max(0.0, model.correctionFrequency * 0.95)
      break

    case 'clarification_request':
      // User asked for clarification - may indicate lower verbosity preference
      // But also may indicate they want more detail, so be conservative
      if (model.verbosityPreference === 'low') {
        updates.verbosityPreference = 'medium'
        updates.verbosityConfidence = Math.min(1.0, model.verbosityConfidence + 0.05)
      }
      break

    case 'execution_approval':
      // User approved execution - may indicate higher risk tolerance
      if (event.metadata?.riskLevel === 'high') {
        if (model.riskTolerance === 'low') {
          updates.riskTolerance = 'medium'
          updates.riskToleranceConfidence = Math.min(1.0, model.riskToleranceConfidence + 0.1)
        } else if (model.riskTolerance === 'medium') {
          updates.riskTolerance = 'high'
          updates.riskToleranceConfidence = Math.min(1.0, model.riskToleranceConfidence + 0.1)
        }
      }
      break

    case 'risk_action':
      // User took a risky action - update risk tolerance
      if (event.metadata?.riskLevel === 'high') {
        updates.riskTolerance = 'high'
        updates.riskToleranceConfidence = Math.min(1.0, model.riskToleranceConfidence + 0.15)
      }
      break
  }

  // Increment interaction count
  updates.interactionCount = model.interactionCount + 1
  updates.lastUpdated = new Date().toISOString()

  // Merge updates
  const updatedModel = { ...model, ...updates }

  // Save to database
  try {
    await supabase.from('user_capability_model').upsert({
      user_id: userId,
      verbosity_preference: updatedModel.verbosityPreference,
      verbosity_confidence: updatedModel.verbosityConfidence,
      risk_tolerance: updatedModel.riskTolerance,
      risk_tolerance_confidence: updatedModel.riskToleranceConfidence,
      correction_frequency: updatedModel.correctionFrequency,
      correction_frequency_confidence: updatedModel.correctionFrequencyConfidence,
      decisiveness: updatedModel.decisiveness,
      decisiveness_confidence: updatedModel.decisivenessConfidence,
      average_response_time: updatedModel.averageResponseTime,
      average_correction_delay: updatedModel.averageCorrectionDelay,
      interaction_count: updatedModel.interactionCount,
      updated_at: updatedModel.lastUpdated,
    })
  } catch (error) {
    console.warn('Failed to update user model:', error)
  }
}

/**
 * Derive adaptive behavior from user model
 */
export function deriveAdaptiveBehavior(
  model: UserCapabilityModel,
  context?: {
    mode?: IntelligenceMode
    domain?: string
    riskLevel?: 'low' | 'medium' | 'high'
  }
): AdaptiveBehavior {
  // Explanation adaptation based on verbosity preference
  let explanationLength: 'short' | 'medium' | 'long'
  let explanationDetail: 'minimal' | 'moderate' | 'comprehensive'
  
  switch (model.verbosityPreference) {
    case 'low':
      explanationLength = 'short'
      explanationDetail = 'minimal'
      break
    case 'high':
      explanationLength = 'long'
      explanationDetail = 'comprehensive'
      break
    default:
      explanationLength = 'medium'
      explanationDetail = 'moderate'
  }

  // Clarifier adaptation based on correction frequency
  // Higher correction frequency = ask more questions
  let clarificationFrequency: 'low' | 'medium' | 'high'
  let clarificationDepth: 'surface' | 'moderate' | 'deep'
  
  if (model.correctionFrequency > 0.3) {
    clarificationFrequency = 'high'
    clarificationDepth = 'deep'
  } else if (model.correctionFrequency > 0.15) {
    clarificationFrequency = 'medium'
    clarificationDepth = 'moderate'
  } else {
    clarificationFrequency = 'low'
    clarificationDepth = 'surface'
  }

  // Execution adaptation based on risk tolerance
  let executionAggressiveness: 'conservative' | 'balanced' | 'aggressive'
  let autoApprovalThreshold: number
  
  switch (model.riskTolerance) {
    case 'low':
      executionAggressiveness = 'conservative'
      autoApprovalThreshold = 0.95 // Very high threshold
      break
    case 'high':
      executionAggressiveness = 'aggressive'
      autoApprovalThreshold = 0.75 // Lower threshold
      break
    default:
      executionAggressiveness = 'balanced'
      autoApprovalThreshold = 0.85
  }

  // Initiative adaptation based on decisiveness
  let initiativeLevel: 'reactive' | 'balanced' | 'proactive'
  let suggestionFrequency: 'low' | 'medium' | 'high'
  
  switch (model.decisiveness) {
    case 'low':
      initiativeLevel = 'reactive'
      suggestionFrequency = 'low'
      break
    case 'high':
      initiativeLevel = 'proactive'
      suggestionFrequency = 'high'
      break
    default:
      initiativeLevel = 'balanced'
      suggestionFrequency = 'medium'
  }

  // Adjust based on context
  if (context?.riskLevel === 'high' && model.riskTolerance === 'high') {
    // Even high risk tolerance users need extra caution for high-risk actions
    executionAggressiveness = 'balanced'
    autoApprovalThreshold = Math.max(autoApprovalThreshold, 0.9)
  }

  return {
    explanationLength,
    explanationDetail,
    clarificationFrequency,
    clarificationDepth,
    executionAggressiveness,
    autoApprovalThreshold,
    initiativeLevel,
    suggestionFrequency,
  }
}

/**
 * Apply adaptive behavior to router output
 */
export function applyAdaptiveBehavior(
  routerOutput: RouterOutput,
  behavior: AdaptiveBehavior
): RouterOutput {
  // Adjust clarification threshold based on clarification frequency
  let adjustedConfidence = { ...routerOutput.confidence }
  
  if (behavior.clarificationFrequency === 'high') {
    // Ask more questions (lower threshold)
    const avgConfidence = (routerOutput.confidence.mode + routerOutput.confidence.domain + routerOutput.confidence.actionability) / 3
    const adjustment = Math.max(0.5, avgConfidence - 0.1)
    adjustedConfidence = {
      mode: Math.max(0, routerOutput.confidence.mode - 0.1),
      domain: routerOutput.confidence.domain,
      actionability: routerOutput.confidence.actionability,
    }
  } else if (behavior.clarificationFrequency === 'low') {
    // Ask fewer questions (higher threshold)
    adjustedConfidence = {
      mode: Math.min(1.0, routerOutput.confidence.mode + 0.1),
      domain: routerOutput.confidence.domain,
      actionability: routerOutput.confidence.actionability,
    }
  }

  const avgConfidence = (adjustedConfidence.mode + adjustedConfidence.domain + adjustedConfidence.actionability) / 3
  return {
    ...routerOutput,
    confidence: adjustedConfidence,
    requiresClarification: avgConfidence < 0.75,
  }
}

/**
 * Adapt explanation text based on verbosity preference
 */
export function adaptExplanation(
  baseExplanation: string,
  behavior: AdaptiveBehavior
): string {
  if (behavior.explanationLength === 'short') {
    // Truncate to first sentence or first 100 chars
    const sentences = baseExplanation.split(/[.!?]+/)
    return sentences[0]?.trim() || baseExplanation.substring(0, 100) + '...'
  } else if (behavior.explanationLength === 'long') {
    // Add more context if available
    return baseExplanation + '\n\nWould you like me to explain any part in more detail?'
  }
  
  return baseExplanation
}

/**
 * Adapt clarification question based on clarification depth
 */
export function adaptClarification(
  baseQuestion: string,
  behavior: AdaptiveBehavior
): string {
  if (behavior.clarificationDepth === 'surface') {
    // Simple yes/no or single choice
    return baseQuestion
  } else if (behavior.clarificationDepth === 'deep') {
    // Add context and multiple options
    return `${baseQuestion}\n\nPlease provide as much detail as possible to help me understand exactly what you need.`
  }
  
  return baseQuestion
}
