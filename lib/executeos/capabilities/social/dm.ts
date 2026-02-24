/**
 * Social DM Capabilities
 * 
 * PHASE 1B: Direct messaging with platform-specific implementations
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../../engine'

export const socialDM = defineCapability({
  id: 'social.dm',
  description: 'Send direct message on social media',
  inputSchema: z.object({
    platform: z.enum(['twitter', 'linkedin', 'instagram', 'facebook']),
    recipient: z.string(), // Username or user ID
    message: z.string(),
  }),
  outputSchema: z.object({
    messageId: z.string().optional(),
    platform: z.string(),
    sent: z.boolean(),
    proofBundle: z.object({
      messageUrl: z.string().optional(),
      screenshot: z.string().optional(),
      timestamp: z.string(),
      method: z.enum(['native', 'browser', 'assisted']),
    }).optional(),
  }),
  riskLevel: 'high',
  requires: [{
    provider: 'social',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Send DM on ${input.platform}`,
      description: `To: ${input.recipient}`,
      recipient: input.recipient,
      content: input.message,
      riskLevel: 'high',
      actionType: 'social',
      editable: true,
    }
  },

  async execute(context, input) {
    // Platform-specific DM implementation with fallback ladder
    // Similar pattern to posting
    
    await emitEvent(context.runId, context.goalId, {
      kind: 'assisted_execute_ready',
      message: `DM ready for ${input.platform} - ${input.recipient}`,
      data: {
        actionType: 'social_dm',
        platform: input.platform,
        recipient: input.recipient,
        message: input.message,
        requiresApproval: true,
        preview: {
          title: `Send DM on ${input.platform}`,
          recipient: input.recipient,
          content: input.message,
          instructions: [
            `Open ${input.platform}`,
            `Navigate to ${input.recipient}'s profile`,
            'Open message/compose',
            'Send the message',
            'Come back and confirm when done',
          ],
        },
      },
    })

    return {
      platform: input.platform,
      sent: false, // Will be marked as sent when user confirms
      proofBundle: {
        timestamp: new Date().toISOString(),
        method: 'assisted' as const,
      },
    }
  },

  idempotencyKey(context, input) {
    return `social_dm_${input.platform}_${input.recipient}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'social.dm',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        platform: input.platform,
        recipient: input.recipient,
        messageLength: input.message.length,
      },
      result: output,
      error,
      riskLevel: 'high',
    }
  },
})
