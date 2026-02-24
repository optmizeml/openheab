/**
 * Fallback Ladder for Missing Connectors
 * 
 * PHASE 2: Graceful fallback when connectors are missing
 * Local Operator → Browser Operator → Assisted → Delegated
 */

import { checkLocalOperatorAvailable } from './local-operator'
import { connectorRegistry } from '@/lib/connectors'
import type { CapabilityResolution } from './capability-resolution'

export type FallbackMethod = 'local_operator' | 'browser_operator' | 'assisted' | 'delegated'

export interface FallbackResult {
  method: FallbackMethod
  available: boolean
  reason?: string
  instructions?: string
  requiresUserAction?: boolean
}

/**
 * Determine fallback method for missing connector
 */
export async function determineFallback(
  capability: string,
  userId: string,
  task: string
): Promise<FallbackResult> {
  // Step 1: Try Local Operator (if task requires authenticated session)
  const requiresAuthSession = capability.includes('gmail') || 
                               capability.includes('linkedin') ||
                               capability.includes('authenticated')
  
  if (requiresAuthSession) {
    const localOperator = await checkLocalOperatorAvailable(userId)
    if (localOperator.available && localOperator.connected) {
      return {
        method: 'local_operator',
        available: true,
        instructions: 'I can automate this in your browser. Approve each final step.',
      }
    }
    
    // Local Operator disconnected - offer to connect OR fallback
    return {
      method: 'local_operator',
      available: false,
      reason: 'Local Operator disconnected',
      instructions: 'I can automate in your browser. Want to enable it?',
      requiresUserAction: true,
    }
  }
  
  // Step 2: Try Browser Operator (server-run Playwright for public web)
  const isPublicWeb = capability.includes('browser') ||
                      capability.includes('web') ||
                      task.toLowerCase().includes('website') ||
                      task.toLowerCase().includes('public')
  
  if (isPublicWeb) {
    const browserConnector = connectorRegistry.getBrowserConnector()
    if (browserConnector) {
      return {
        method: 'browser_operator',
        available: true,
        instructions: 'I can do this using browser automation. This will run on our servers.',
      }
    }
  }
  
  // Step 3: Try Assisted Path (step-by-step instructions)
  return {
    method: 'assisted',
    available: true,
    instructions: generateAssistedInstructions(task, capability),
    requiresUserAction: true,
  }
}

/**
 * Generate assisted instructions
 */
function generateAssistedInstructions(task: string, capability: string): string {
  if (capability.includes('email.send')) {
    return `Here's how to send this email:\n\n1. Open Gmail\n2. Click Compose\n3. Paste the recipient, subject, and body below\n4. Click Send\n\nI'll provide copy-ready content.`
  }
  
  if (capability.includes('calendar.create')) {
    return `Here's how to create this calendar event:\n\n1. Open Google Calendar\n2. Click Create Event\n3. Fill in the details below\n4. Save\n\nI'll provide all the details.`
  }
  
  if (capability.includes('browser.submit')) {
    return `Here's how to complete this:\n\n1. Navigate to the website\n2. Fill in the form fields below\n3. Submit\n\nI'll provide copy-ready values for each field.`
  }
  
  return `Here's how to complete this:\n\n1. [Step 1]\n2. [Step 2]\n3. [Step 3]\n\nI'll provide detailed instructions.`
}

/**
 * Get fallback message for UI
 */
export function getFallbackMessage(result: FallbackResult): string {
  if (result.method === 'local_operator' && !result.available) {
    return 'I can automate in your browser. Want to enable it?'
  }
  
  if (result.method === 'browser_operator') {
    return 'I can do this using browser automation on our servers.'
  }
  
  if (result.method === 'assisted') {
    return 'I\'ll provide step-by-step instructions you can follow.'
  }
  
  return 'I\'ll help you complete this.'
}
