/**
 * Human-in-Loop Fallback for Phone Calls
 * 
 * PHASE 1A: When calling isn't available, generate script + checklist
 */

import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../../engine'

export interface CallFallback {
  script: string
  checklist: string[]
  phoneNumber: string
  context: string
}

/**
 * Generate call script and checklist for manual execution
 */
export async function generateCallFallback(
  context: {
    goalId: string
    runId: string
    userId: string
    stepId: string
  },
  phoneNumber: string,
  purpose: string,
  contextInfo?: Record<string, any>
): Promise<CallFallback> {
  const { getOpenAIClient } = await import('@/lib/openai')
  const openai = getOpenAIClient()

  // Generate call script
  const scriptPrompt = `Generate a professional phone call script for this purpose:

Purpose: ${purpose}
Phone Number: ${phoneNumber}
Context: ${JSON.stringify(contextInfo || {})}

Create a natural, conversational script that:
- Introduces yourself
- States the purpose clearly
- Asks for what you need
- Handles common responses (interested, not interested, callback requested)
- Closes professionally

Return only the script text, no markdown.`

  const scriptResponse = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: 'You are a professional phone script writer. Create natural, effective call scripts.',
      },
      {
        role: 'user',
        content: scriptPrompt,
      },
    ],
    temperature: 0.7,
  })

  const script = scriptResponse.choices[0]?.message?.content || ''

  // Generate checklist
  const checklist = [
    'Call the number at a good time',
    'Introduce yourself and state your purpose',
    'Listen actively to their response',
    'Take notes on key points',
    'Confirm next steps if applicable',
    'Thank them for their time',
    'Update the system with the outcome',
  ]

  // Emit event with fallback
  await emitEvent(context.runId, context.goalId, {
    kind: 'assisted_execute_ready',
    message: `Call script and checklist ready for ${phoneNumber}`,
    data: {
      script,
      checklist,
      phoneNumber,
      purpose,
      actionType: 'phone_call_fallback',
      requiresApproval: false,
      preview: {
        title: `Call script for ${phoneNumber}`,
        content: script,
        checklist,
      },
    },
  })

  return {
    script,
    checklist,
    phoneNumber,
    context: purpose,
  }
}
