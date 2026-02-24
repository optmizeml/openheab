/**
 * PHASE 4: Risk Intelligence Helper Functions
 * 
 * Helper function for risk confirmation
 */

import { assessTaskRisk } from './risk-intelligence'
import type { RouterOutput } from './router'

/**
 * Check if risk confirmation is required
 */
export async function requiresRiskConfirmation(
  userId: string,
  message: string,
  routerOutput: RouterOutput
): Promise<{
  requiresConfirmation: boolean
  assessment?: any
  confirmationMessage?: string
}> {
  const assessment = await assessTaskRisk(userId, message, routerOutput)

  if (assessment.requiresConfirmation) {
    return {
      requiresConfirmation: true,
      assessment,
      confirmationMessage: assessment.riskExplanation || 'This action requires confirmation due to risk level.',
    }
  }

  return {
    requiresConfirmation: false,
    assessment,
  }
}
