/**
 * Correction Handler
 * 
 * Helper function to handle user corrections in conversation flow
 * This can be called when user provides correction feedback
 */

import { detectAndLearnCorrection, type CorrectionContext } from './correction-learning'
import { RouterOutput } from './router'
import { ExecutionPlan } from './planner'

export interface CorrectionHandlerOptions {
  userId: string
  originalMessage: string
  originalResponse: string | ExecutionPlan
  routerOutput: RouterOutput
  correctionMessage: string
}

/**
 * Handle user correction
 * 
 * This should be called when:
 * - User says "wrong", "that's not what I meant", etc.
 * - User provides negative feedback with correction text
 * - User overrides an action
 */
export async function handleUserCorrection(
  options: CorrectionHandlerOptions
): Promise<{
  learned: boolean
  ruleId?: string
  message: string
}> {
  const { userId, originalMessage, originalResponse, routerOutput, correctionMessage } = options

  const context: CorrectionContext = {
    userMessage: originalMessage,
    originalResponse,
    routerOutput,
    correctionMessage,
    userId,
  }

  try {
    const rule = await detectAndLearnCorrection(context)

    if (rule) {
      return {
        learned: true,
        ruleId: rule.id,
        message: `I understand. I've learned from this correction and will apply it in the future.`,
      }
    }

    return {
      learned: false,
      message: `I understand. Thank you for the feedback.`,
    }
  } catch (error) {
    console.warn('Failed to handle correction:', error)
    return {
      learned: false,
      message: `I understand. Thank you for the feedback.`,
    }
  }
}
