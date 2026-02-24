/**
 * Initiative Engine
 * 
 * Proactively extends work, anticipates follow-ups, closes loops.
 * 
 * Key Differentiator: ChatGPT waits, ExecuteOS moves.
 */

import { RouterOutput } from './router'
import { ExecutionPlanCanonical } from './types/canonical'
import { getOpenAIClient } from '@/lib/openai'

export interface InitiativeExtension {
  shouldExtend: boolean
  extensionType: 'anticipate_followup' | 'close_loop' | 'remove_future_effort' | 'monitor_outcome'
  extensionAction: string
  confidence: number
}

/**
 * Analyze if system should proactively extend work
 */
export async function analyzeInitiative(
  userMessage: string,
  routerOutput: RouterOutput,
  currentResponse: string,
  plan?: ExecutionPlanCanonical,
  userId?: string
): Promise<InitiativeExtension | null> {
  const openai = getOpenAIClient()

  // Only extend for THINK and PREPARE modes (EXECUTE already handles follow-ups)
  if (routerOutput.mode === 'EXECUTE') {
    return null
  }

  const prompt = `Analyze if the system should proactively extend work beyond what was requested.

User Request: "${userMessage}"
Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}
Current Response: "${currentResponse.substring(0, 500)}"

Should the system proactively:
1. Anticipate follow-ups (e.g., "I'll monitor objections and refine it")
2. Close loops (e.g., "I'll check back if this doesn't work")
3. Remove future effort (e.g., "I'll adjust it for cold calls and DMs")
4. Monitor outcome (e.g., "I'll track responses and adjust")

Return JSON:
{
  "shouldExtend": true/false,
  "extensionType": "anticipate_followup" | "close_loop" | "remove_future_effort" | "monitor_outcome",
  "extensionAction": "Specific action to take (e.g., 'I'll adjust it for cold calls and DMs')",
  "confidence": 0.0-1.0
}

Only extend if:
- High confidence (>0.7)
- Adds clear value
- Doesn't overpromise
- Feels natural, not forced`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an initiative analyzer. Determine if proactive extension adds value.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    
    if (result.shouldExtend && result.confidence > 0.7) {
      return {
        shouldExtend: true,
        extensionType: result.extensionType,
        extensionAction: result.extensionAction,
        confidence: result.confidence,
      }
    }

    return null
  } catch (error) {
    console.warn('Initiative analysis failed:', error)
    return null
  }
}

/**
 * Generate continuation statement with initiative
 */
export function generateInitiativeContinuation(
  extension: InitiativeExtension
): string {
  switch (extension.extensionType) {
    case 'anticipate_followup':
      return extension.extensionAction
    case 'close_loop':
      return extension.extensionAction
    case 'remove_future_effort':
      return extension.extensionAction
    case 'monitor_outcome':
      return extension.extensionAction
    default:
      return "I'll adjust if needed."
  }
}
