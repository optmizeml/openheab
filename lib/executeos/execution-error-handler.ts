/**
 * Execution Error Handler
 * 
 * PHASE A3: Fix "Doesn't Execute Properly" Issues
 * 
 * Provides clear, user-friendly error messages and recovery paths
 */

import { getOpenAIClient } from '@/lib/openai'

export interface ExecutionError {
  type: 'missing_input' | 'connector_disconnected' | 'router_misclassification' | 'execution_failed' | 'unknown'
  message: string
  missingInputs?: Array<{ field: string; description: string; example?: string }>
  recoveryPath?: 'clarify' | 'fallback' | 'retry' | 'assisted'
  instructions?: string
}

/**
 * Generate user-friendly error message from execution failure
 */
export async function generateExecutionError(
  error: any,
  context: {
    capability: string
    stepId: string
    inputs?: Record<string, any>
    userId?: string
  }
): Promise<ExecutionError> {
  const errorMessage = error.message || String(error)
  const lowerError = errorMessage.toLowerCase()

  // Missing inputs
  if (lowerError.includes('missing') || lowerError.includes('required') || lowerError.includes('not provided')) {
    const missingInputs = await extractMissingInputs(context.capability, context.inputs || {})
    return {
      type: 'missing_input',
      message: generateMissingInputMessage(missingInputs),
      missingInputs,
      recoveryPath: 'clarify',
      instructions: generateInputInstructions(missingInputs),
    }
  }

  // Connector disconnected
  if (lowerError.includes('not connected') || 
      lowerError.includes('disconnected') || 
      lowerError.includes('expired') ||
      lowerError.includes('token') ||
      lowerError.includes('authentication')) {
    return {
      type: 'connector_disconnected',
      message: generateConnectorDisconnectedMessage(context.capability),
      recoveryPath: 'fallback',
      instructions: generateConnectorReconnectInstructions(context.capability),
    }
  }

  // Router misclassification (shouldn't execute)
  if (lowerError.includes('not allowed') || 
      lowerError.includes('blocked') ||
      lowerError.includes('content only')) {
    return {
      type: 'router_misclassification',
      message: 'Waiting on you: clarify what you want me to do. Next: reply with the detail.',
      recoveryPath: 'clarify',
      instructions: 'Please clarify whether you want me to generate content, create a plan, or actually execute this.',
    }
  }

  // Generic execution failure
  return {
    type: 'execution_failed',
    message: generateGenericErrorMessage(context.capability, errorMessage),
    recoveryPath: 'retry',
    instructions: 'I\'ll try again in a moment. If it still fails, I\'ll provide step-by-step instructions.',
  }
}

/**
 * Extract missing inputs from capability and current inputs
 */
async function extractMissingInputs(
  capability: string,
  inputs: Record<string, any>
): Promise<Array<{ field: string; description: string; example?: string }>> {
  const missing: Array<{ field: string; description: string; example?: string }> = []

  // Email sending
  if (capability.includes('email.send')) {
    if (!inputs.recipients || !Array.isArray(inputs.recipients) || inputs.recipients.length === 0) {
      missing.push({
        field: 'recipients',
        description: 'Who should receive this email?',
        example: 'john@example.com, jane@example.com',
      })
    }
    if (!inputs.subject || typeof inputs.subject !== 'string' || inputs.subject.trim().length === 0) {
      missing.push({
        field: 'subject',
        description: 'What should the email subject be?',
        example: 'Follow-up on our conversation',
      })
    }
    if (!inputs.body || typeof inputs.body !== 'string' || inputs.body.trim().length === 0) {
      missing.push({
        field: 'body',
        description: 'What should the email say?',
        example: 'Hi, I wanted to follow up on...',
      })
    }
  }

  // Calendar booking
  if (capability.includes('calendar.create')) {
    if (!inputs.attendees || !Array.isArray(inputs.attendees) || inputs.attendees.length === 0) {
      missing.push({
        field: 'attendees',
        description: 'Who should be invited?',
        example: 'john@example.com, jane@example.com',
      })
    }
    if (!inputs.datetime || typeof inputs.datetime !== 'string') {
      missing.push({
        field: 'datetime',
        description: 'When should this meeting happen?',
        example: '2024-01-15T14:00:00Z or "tomorrow at 2pm"',
      })
    }
    if (!inputs.title || typeof inputs.title !== 'string' || inputs.title.trim().length === 0) {
      missing.push({
        field: 'title',
        description: 'What should the meeting be called?',
        example: 'Project Kickoff',
      })
    }
  }

  // Social posting
  if (capability.includes('social.post')) {
    if (!inputs.content || typeof inputs.content !== 'string' || inputs.content.trim().length === 0) {
      missing.push({
        field: 'content',
        description: 'What should the post say?',
        example: 'Excited to share...',
      })
    }
    if (!inputs.platform || typeof inputs.platform !== 'string') {
      missing.push({
        field: 'platform',
        description: 'Which platform should I post to?',
        example: 'LinkedIn, Twitter, or Instagram',
      })
    }
  }

  return missing
}

/**
 * Generate user-friendly missing input message
 */
function generateMissingInputMessage(
  missingInputs: Array<{ field: string; description: string; example?: string }>
): string {
  if (missingInputs.length === 0) {
    return 'I need more information to proceed.'
  }

  if (missingInputs.length === 1) {
    return `I need to know: ${missingInputs[0].description}`
  }

  const descriptions = missingInputs.map(m => m.description).join(', ')
  return `I need a few things: ${descriptions}`
}

/**
 * Generate input instructions
 */
function generateInputInstructions(
  missingInputs: Array<{ field: string; description: string; example?: string }>
): string {
  if (missingInputs.length === 0) {
    return 'Please provide the missing information.'
  }

  const instructions = missingInputs.map((input, idx) => {
    let instruction = `${idx + 1}. ${input.description}`
    if (input.example) {
      instruction += ` (e.g., "${input.example}")`
    }
    return instruction
  }).join('\n')

  return `Please provide:\n\n${instructions}`
}

/**
 * Generate connector disconnected message
 */
function generateConnectorDisconnectedMessage(capability: string): string {
  if (capability.includes('email') || capability.includes('gmail')) {
    return 'Can\'t send emails right now. Gmail connection may have expired. Next: reconnect in Settings or use the content I provided.'
  }
  
  if (capability.includes('calendar')) {
    return 'Can\'t create calendar events right now. Calendar connection may have expired. Next: reconnect in Settings or use the event details I provided.'
  }
  
  if (capability.includes('social')) {
    return 'Can\'t post to social right now. Connection may have expired. Next: reconnect in Settings or use the post content I provided.'
  }

  return 'Can\'t complete this right now. Connection may have expired. Next: reconnect in Settings or use the step-by-step instructions I provided.'
}

/**
 * Generate connector reconnect instructions
 */
function generateConnectorReconnectInstructions(capability: string): string {
  if (capability.includes('email') || capability.includes('gmail')) {
    return 'To reconnect Gmail:\n1. Go to Settings → Integrations\n2. Click "Connect Gmail"\n3. Authorize the connection\n\nOr I can provide the email content for you to send manually.'
  }
  
  if (capability.includes('calendar')) {
    return 'To reconnect Google Calendar:\n1. Go to Settings → Integrations\n2. Click "Connect Google Calendar"\n3. Authorize the connection\n\nOr I can provide the event details for you to add manually.'
  }

  return 'To reconnect:\n1. Go to Settings → Integrations\n2. Find the integration and click "Connect"\n3. Authorize the connection\n\nOr I can provide step-by-step instructions to complete this manually.'
}

/**
 * Generate generic error message
 */
function generateGenericErrorMessage(capability: string, errorMessage: string): string {
  // Remove technical details
  const cleanError = errorMessage
    .replace(/Error: /gi, '')
    .replace(/Failed to /gi, '')
    .replace(/Cannot /gi, '')
    .replace(/Unable to /gi, '')

  if (capability.includes('email')) {
    return `I couldn't send the email. ${cleanError}`
  }
  
  if (capability.includes('calendar')) {
    return `I couldn't create the calendar event. ${cleanError}`
  }
  
  if (capability.includes('social')) {
    return `I couldn't post to social media. ${cleanError}`
  }

  return `I couldn't complete this step. ${cleanError}`
}

/**
 * Generate clarification question for missing inputs
 */
export async function generateClarificationQuestion(
  missingInputs: Array<{ field: string; description: string; example?: string }>,
  intentText: string
): Promise<{ question: string; options: Array<{ label: string; value: string; explanation: string }> }> {
  if (missingInputs.length === 0) {
    return {
      question: 'I need more information to proceed. What would you like me to do?',
      options: [
        { label: 'Provide the information', value: 'provide', explanation: 'I\'ll ask for what I need' },
        { label: 'Skip this step', value: 'skip', explanation: 'I\'ll move to the next step' },
      ],
    }
  }

  if (missingInputs.length === 1) {
    const input = missingInputs[0]
    return {
      question: input.description,
      options: [
        { label: 'I\'ll provide it', value: 'provide', explanation: `Tell me: ${input.description}` },
        { label: 'Skip this step', value: 'skip', explanation: 'I\'ll move to the next step' },
      ],
    }
  }

  // Multiple missing inputs - generate a helpful question
  const openai = getOpenAIClient()
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful assistant that asks clear, friendly questions. Generate a single question that asks for all missing information at once.',
        },
        {
          role: 'user',
          content: `The user asked: "${intentText}"\n\nI need:\n${missingInputs.map(m => `- ${m.description}`).join('\n')}\n\nGenerate a single, friendly question that asks for all of this information.`,
        },
      ],
      temperature: 0.7,
      max_tokens: 100,
    })

    const question = response.choices[0]?.message?.content || 'I need a few things to proceed. Can you provide them?'
    
    return {
      question,
      options: [
        { label: 'I\'ll provide everything', value: 'provide', explanation: 'I\'ll ask for each piece of information' },
        { label: 'Skip this step', value: 'skip', explanation: 'I\'ll move to the next step' },
      ],
    }
  } catch (error) {
    return {
      question: `I need: ${missingInputs.map(m => m.description).join(', ')}`,
      options: [
        { label: 'I\'ll provide it', value: 'provide', explanation: 'I\'ll ask for each piece of information' },
        { label: 'Skip this step', value: 'skip', explanation: 'I\'ll move to the next step' },
      ],
    }
  }
}
