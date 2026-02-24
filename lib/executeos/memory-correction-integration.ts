/**
 * PHASE 7: Memory Correction Integration
 * 
 * Integrates memory correction into world model and conversation handler
 */

import { detectCorrectionIntent, forgetBelief, correctBelief, updateBelief, reviewMemory } from './memory-correction'
import { getWorldModelContext } from './world-model'

/**
 * Process memory correction from user message
 */
export async function processMemoryCorrection(
  userId: string,
  message: string
): Promise<{
  isCorrection: boolean
  processed: boolean
  message?: string
}> {
  const detection = await detectCorrectionIntent(message)

  if (!detection.isCorrection) {
    return { isCorrection: false, processed: false }
  }

  // Get world model context to find beliefs to correct
  const worldContext = await getWorldModelContext(userId, message, 'other')

  if (detection.type === 'forget' && detection.target) {
    // Find belief to forget
    const beliefs = (worldContext as any).beliefs?.filter((b: any) => 
      b.attribute.includes(detection.target || '') ||
      JSON.stringify(b.value).includes(detection.target || '')
    )

    if (beliefs.length > 0) {
      await forgetBelief(userId, beliefs[0].id, `User requested to forget: ${detection.target}`)
      return {
        isCorrection: true,
        processed: true,
        message: `I've forgotten that.`,
      }
    }
  }

  if (detection.type === 'correct' || detection.type === 'update') {
    // This would need more sophisticated parsing to extract what's wrong and what's correct
    // For now, return acknowledgment
    return {
      isCorrection: true,
      processed: true,
      message: `I'll update my understanding. Can you tell me what the correct information is?`,
    }
  }

  return { isCorrection: true, processed: false }
}
