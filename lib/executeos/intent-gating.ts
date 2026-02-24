/**
 * Intent Gating Layer
 * CRITICAL: Prevents execution unless user explicitly requests real-world actions
 * 
 * Core Rule: Content ≠ Execution
 * - "Write me a script" → THINK (no execution)
 * - "Send this to 100 leads" → EXECUTE (execution allowed)
 */

import { getOpenAIClient } from '@/lib/openai'

export type IntentMode = 'THINK' | 'PREPARE' | 'EXECUTE'

export interface IntentClassification {
  mode: IntentMode
  confidence: number
  reasoning?: string
  requiresClarification?: boolean
  clarificationQuestion?: string
}

/**
 * Classify user intent into THINK, PREPARE, or EXECUTE
 * 
 * THINK: Content creation, explanation, reasoning, editing, scripts, copy, ideas
 *        NO execution allowed
 * 
 * PREPARE: Planning, structuring, drafting campaigns, generating assets
 *          NO execution allowed
 * 
 * EXECUTE: Explicit real-world actions (sending, applying, booking, messaging, browsing)
 *          Execution allowed ONLY here
 */
export async function classifyIntent(intentText: string): Promise<IntentClassification> {
  const openai = getOpenAIClient()

  const prompt = `You are an intent classifier. Your job is to determine if the user wants:
1. THINK - Content creation, explanation, reasoning, editing, scripts, copy, ideas (NO execution)
2. PREPARE - Planning, structuring, drafting campaigns, generating assets (NO execution)
3. EXECUTE - Explicit real-world actions like sending, applying, booking, messaging, browsing (execution allowed)

CRITICAL RULES:
- Content generation ≠ Execution
- "Write me a sales script" → THINK (no execution)
- "Create a pitch" → THINK (no execution)
- "Explain how to sell X" → THINK (no execution)
- "Draft outreach copy" → PREPARE (no execution)
- "Plan a campaign" → PREPARE (no execution)
- "Send this script to 100 leads" → EXECUTE (execution allowed)
- "Apply to jobs" → EXECUTE (execution allowed)
- "Book a meeting" → EXECUTE (execution allowed)
- "Send an email" → EXECUTE (execution allowed)

When in doubt, ask for clarification. If confidence < 0.85, set requiresClarification: true.

User Intent: "${intentText}"

Return JSON:
{
  "mode": "THINK" | "PREPARE" | "EXECUTE",
  "confidence": 0.0-1.0,
  "reasoning": "Brief explanation",
  "requiresClarification": boolean,
  "clarificationQuestion": "Question to ask if requiresClarification is true"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a precise intent classifier. Always return valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2, // Low temperature for consistent classification
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      // Default to THINK if classification fails (safe default)
      return {
        mode: 'THINK',
        confidence: 0.5,
        reasoning: 'Classification failed, defaulting to safe mode',
        requiresClarification: true,
        clarificationQuestion: 'Do you want me to write/create content, or actually execute actions?',
      }
    }

    const parsed = JSON.parse(content)
    
    // Validate mode
    const mode = parsed.mode as IntentMode
    if (!['THINK', 'PREPARE', 'EXECUTE'].includes(mode)) {
      return {
        mode: 'THINK',
        confidence: 0.5,
        reasoning: 'Invalid mode returned, defaulting to safe mode',
        requiresClarification: true,
        clarificationQuestion: 'Do you want me to write/create content, or actually execute actions?',
      }
    }

    const confidence = Math.max(0, Math.min(1, parsed.confidence || 0.5))

    return {
      mode,
      confidence,
      reasoning: parsed.reasoning || '',
      requiresClarification: parsed.requiresClarification || confidence < 0.85,
      clarificationQuestion: parsed.clarificationQuestion || 
        (confidence < 0.85 
          ? 'Do you want me to write/create content, or actually execute actions?'
          : undefined),
    }
  } catch (error: any) {
    console.error('Error classifying intent:', error)
    
    // Default to THINK on error (safe default)
    return {
      mode: 'THINK',
      confidence: 0.5,
      reasoning: 'Classification error, defaulting to safe mode',
      requiresClarification: true,
      clarificationQuestion: 'Do you want me to write/create content, or actually execute actions?',
    }
  }
}

/**
 * Check if execution is allowed for this intent mode
 */
export function isExecutionAllowed(mode: IntentMode): boolean {
  return mode === 'EXECUTE'
}

/**
 * Get user-friendly message when execution is blocked
 */
export function getExecutionBlockedMessage(mode: IntentMode): string {
  switch (mode) {
    case 'THINK':
      return "I'm not going to take action unless you ask me to. I can write or explain this first."
    case 'PREPARE':
      return "I'm not going to take action unless you ask me to. I can plan or draft this first."
    case 'EXECUTE':
      return '' // Execution is allowed
    default:
      return "I'm not going to take action unless you ask me to. I can write or plan this first."
  }
}
