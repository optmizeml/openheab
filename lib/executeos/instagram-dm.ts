/**
 * Instagram DM Human-in-Loop Mode
 * Phase 3: Prepare DMs, generate deep links, mark as sent, suggest replies
 */

import { createClient } from '@/lib/supabase/server'
import { emitEvent } from './engine'

export interface DMMessage {
  recipient: string // Instagram username
  message: string
  goalId: string
  runId: string
  stepId: string
}

/**
 * Prepare a DM message for Instagram
 */
export async function prepareDMMessage(
  recipient: string,
  message: string,
  context: {
    goalId: string
    runId: string
    stepId: string
    userId: string
  }
): Promise<DMMessage> {
  const dm: DMMessage = {
    recipient,
    message,
    goalId: context.goalId,
    runId: context.runId,
    stepId: context.stepId,
  }

  // Store in DB for tracking
  const supabase = await createClient()
  await supabase.from('execution_audit').insert({
    goal_id: context.goalId,
    run_id: context.runId,
    user_id: context.userId,
    action_type: 'dm_prepared',
    capability: 'instagram.dm',
    params: dm,
    decision: 'pending_user_action',
  })

  // Emit event
  await emitEvent(context.runId, context.goalId, {
    kind: 'assisted_execute_ready',
    message: `DM prepared for ${recipient}`,
    data: {
      stepId: context.stepId,
      capability: 'instagram.dm',
      action: 'send_dm',
      recipient,
      message,
    },
  })

  return dm
}

/**
 * Generate Instagram deep link for DM
 * Format: instagram://direct-inbox?username={username}
 */
export function getDMDeepLink(username: string, message?: string): string {
  // Remove @ if present
  const cleanUsername = username.replace('@', '')
  
  // Instagram deep link format
  let deepLink = `instagram://direct-inbox?username=${encodeURIComponent(cleanUsername)}`
  
  // If message provided, encode it (Instagram may support pre-filled message)
  if (message) {
    deepLink += `&text=${encodeURIComponent(message)}`
  }
  
  return deepLink
}

/**
 * Generate web fallback link
 */
export function getDMWebLink(username: string): string {
  const cleanUsername = username.replace('@', '')
  return `https://www.instagram.com/direct/inbox/?username=${encodeURIComponent(cleanUsername)}`
}

/**
 * Mark DM as sent (after user confirms)
 */
export async function markDMSent(
  dm: DMMessage,
  userId: string
): Promise<void> {
  const supabase = await createClient()

  // Update audit record
  await supabase
    .from('execution_audit')
    .update({
      decision: 'completed',
      metadata: { sentAt: new Date().toISOString() },
    })
    .eq('goal_id', dm.goalId)
    .eq('run_id', dm.runId)
    .eq('action_type', 'dm_prepared')
    .eq('user_id', userId)

  // Emit completion event
  await emitEvent(dm.runId, dm.goalId, {
    kind: 'plan_step_completed',
    message: `DM sent to ${dm.recipient}`,
    data: {
      stepId: dm.stepId,
      capability: 'instagram.dm',
      recipient: dm.recipient,
    },
  })
}

/**
 * Suggest reply based on pasted text
 * Uses simple keyword matching (can be enhanced with LLM)
 */
export async function suggestReply(
  pastedText: string,
  originalMessage: string,
  context: {
    goalId: string
    runId: string
    userId: string
  }
): Promise<string> {
  const text = pastedText.toLowerCase()

  // Simple keyword-based suggestions
  if (text.includes('interested') || text.includes('yes') || text.includes('sounds good')) {
    return `Great! ${originalMessage.includes('calendly') || originalMessage.includes('schedule') ? 'Here\'s the link to schedule: [CALENDLY_LINK]' : 'Let me know how you\'d like to proceed.'}`
  }

  if (text.includes('not interested') || text.includes('no thanks') || text.includes('unsubscribe')) {
    return 'Thanks for letting me know. Have a great day!'
  }

  if (text.includes('more info') || text.includes('tell me more') || text.includes('details')) {
    return `I'd be happy to share more details. ${originalMessage} Would you like to schedule a quick call?`
  }

  if (text.includes('price') || text.includes('cost') || text.includes('how much')) {
    return 'I\'d love to discuss pricing based on your specific needs. Can we schedule a quick call?'
  }

  // Default friendly response
  return `Thanks for your message! ${originalMessage.includes('calendly') || originalMessage.includes('schedule') ? 'Would you like to schedule a time to chat?' : 'How can I help you further?'}`
}

/**
 * Create DM step for execution plan
 */
export function createDMStep(
  recipient: string,
  message: string,
  stepId: string
): any {
  return {
    id: stepId,
    description: `Send Instagram DM to ${recipient}`,
    requiredCapabilities: ['messaging.prepareDM'],
    executionMode: 'assisted_execute',
    riskLevel: 'medium',
    requiredIntegrations: ['instagram'],
    unblockAction: 'approve_step',
    metadata: {
      recipient,
      message,
      platform: 'instagram',
    },
  }
}
