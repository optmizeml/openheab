/**
 * User Calibration Memory
 * 
 * Tracks per-user calibration to adjust behavior:
 * - Clarification aggressiveness
 * - Output length
 * - Inference thresholds
 * 
 * Never stores sensitive content.
 */

import { createClient } from '@/lib/supabase/server'

export interface UserCalibration {
  userId: string
  acceptanceRate: number // How often user accepts without follow-up (0-1)
  correctionRate: number // How often user says "that's wrong" (0-1)
  intentCorrectionRate: number // How often user corrects intent (0-1)
  preferredVerbosity: 'concise' | 'medium' | 'detailed'
  preferredInitiative: 'conservative' | 'balanced' | 'proactive'
  clarificationThreshold: number // Adjusted based on acceptance rate
  inferenceThreshold: number // Adjusted based on correction rate
  lastUpdated: string
}

/**
 * Get user calibration (with defaults for new users)
 */
export async function getUserCalibration(userId: string): Promise<UserCalibration> {
  const supabase = await createClient()

  try {
    const { data, error } = await supabase
      .from('user_calibration')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (error || !data) {
      // Return defaults for new user
      return getDefaultCalibration(userId)
    }

    return {
      userId: data.user_id,
      acceptanceRate: data.acceptance_rate || 0.8,
      correctionRate: data.correction_rate || 0.1,
      intentCorrectionRate: data.intent_correction_rate || 0.05,
      preferredVerbosity: data.preferred_verbosity || 'medium',
      preferredInitiative: data.preferred_initiative || 'balanced',
      clarificationThreshold: data.clarification_threshold || 0.75,
      inferenceThreshold: data.inference_threshold || 0.7,
      lastUpdated: data.updated_at,
    }
  } catch (error) {
    console.warn('Failed to get user calibration:', error)
    return getDefaultCalibration(userId)
  }
}

/**
 * Get default calibration for new users
 */
function getDefaultCalibration(userId: string): UserCalibration {
  return {
    userId,
    acceptanceRate: 0.8, // Assume 80% acceptance initially
    correctionRate: 0.1, // Assume 10% corrections
    intentCorrectionRate: 0.05, // Assume 5% intent corrections
    preferredVerbosity: 'medium',
    preferredInitiative: 'balanced',
    clarificationThreshold: 0.75, // Conservative for new users
    inferenceThreshold: 0.7, // Conservative for new users
    lastUpdated: new Date().toISOString(),
  }
}

/**
 * Update calibration based on user feedback
 */
export async function updateCalibration(
  userId: string,
  event: 'accepted' | 'corrected' | 'intent_corrected' | 'rephrased'
): Promise<void> {
  const supabase = await createClient()

  const calibration = await getUserCalibration(userId)

  // Update rates based on event
  let newAcceptanceRate = calibration.acceptanceRate
  let newCorrectionRate = calibration.correctionRate
  let newIntentCorrectionRate = calibration.intentCorrectionRate

  // Simple moving average (could be more sophisticated)
  const alpha = 0.1 // Learning rate

  if (event === 'accepted') {
    newAcceptanceRate = calibration.acceptanceRate * (1 - alpha) + 1.0 * alpha
    newCorrectionRate = calibration.correctionRate * (1 - alpha) + 0.0 * alpha
  } else if (event === 'corrected') {
    newAcceptanceRate = calibration.acceptanceRate * (1 - alpha) + 0.5 * alpha
    newCorrectionRate = calibration.correctionRate * (1 - alpha) + 1.0 * alpha
  } else if (event === 'intent_corrected') {
    newIntentCorrectionRate = calibration.intentCorrectionRate * (1 - alpha) + 1.0 * alpha
  }

  // Adjust thresholds based on rates
  // Higher acceptance = lower clarification threshold (ask less)
  // Higher correction = higher clarification threshold (ask more)
  const clarificationThreshold = Math.max(
    0.6,
    Math.min(0.9, 0.75 + (calibration.correctionRate - 0.1) * 0.5)
  )

  const inferenceThreshold = Math.max(
    0.5,
    Math.min(0.9, 0.7 + (calibration.correctionRate - 0.1) * 0.4)
  )

  // Upsert calibration
  try {
    await supabase.from('user_calibration').upsert({
      user_id: userId,
      acceptance_rate: newAcceptanceRate,
      correction_rate: newCorrectionRate,
      intent_correction_rate: newIntentCorrectionRate,
      clarification_threshold: clarificationThreshold,
      inference_threshold: inferenceThreshold,
      updated_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to update calibration:', error)
  }
}

/**
 * Apply calibration to router/clarifier behavior
 */
export function applyCalibration(
  calibration: UserCalibration,
  baseClarificationThreshold: number,
  baseInferenceThreshold: number
): {
  clarificationThreshold: number
  inferenceThreshold: number
  verbosity: 'concise' | 'medium' | 'detailed'
} {
  return {
    clarificationThreshold: Math.max(
      baseClarificationThreshold,
      calibration.clarificationThreshold
    ),
    inferenceThreshold: Math.max(
      baseInferenceThreshold,
      calibration.inferenceThreshold
    ),
    verbosity: calibration.preferredVerbosity,
  }
}
