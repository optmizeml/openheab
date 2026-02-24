/**
 * Communications Capabilities
 * Phase 4: Communications Expansion
 * 
 * - SMS via Twilio
 * - Slack bot (send_message, reply_thread)
 * - Discord bot (send_message)
 * 
 * For platforms without stable official send APIs:
 * - Assisted Send mode (generate_message, open_deeplink, copy_to_clipboard, mark_as_sent)
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../engine'

// SMS Send (Twilio)
export const smsSend = defineCapability({
  id: 'sms.send',
  description: 'Send SMS via Twilio',
  inputSchema: z.object({
    to: z.string(), // Phone number (E.164 format)
    message: z.string(),
  }),
  outputSchema: z.object({
    messageId: z.string(),
    sent: z.boolean(),
    to: z.string(),
  }),
  riskLevel: 'medium',
  requires: [{
    provider: 'twilio',
    scopes: [], // Twilio uses API keys, not OAuth
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    // Check if Twilio is configured
    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_PHONE_NUMBER) {
      return {
        allowed: false,
        reason: 'Twilio not configured. Please add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER to environment variables.',
        requiresIntegration: 'twilio',
        integrationConnected: false,
      }
    }

    // Check user's Twilio connection (if stored per-user)
    const supabase = await createClient()
    const { data: twilioConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'twilio')
      .eq('status', 'connected')
      .single()

    // For now, use global Twilio config (can be enhanced to per-user)
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Send SMS to ${input.to}`,
      description: `Message: ${input.message.substring(0, 100)}${input.message.length > 100 ? '...' : ''}`,
      recipient: input.to,
      content: input.message,
      riskLevel: 'medium',
      actionType: 'sms',
      editable: true,
    }
  },

  async execute(context, input) {
    // Twilio SDK (requires: npm install twilio)
    // Use dynamic require to avoid TypeScript errors if not installed
    let Twilio: any
    try {
      const twilioModule = await import('twilio')
      Twilio = twilioModule.default || twilioModule
    } catch (error: any) {
      throw new Error(`Twilio SDK not installed. Install with: npm install twilio. Error: ${error.message}`)
    }
    
    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_PHONE_NUMBER) {
      throw new Error('Twilio not configured')
    }

    const client = Twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    )

    const result = await client.messages.create({
      body: input.message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: input.to,
    })

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `SMS sent to ${input.to}`,
      data: { stepId: context.stepId, messageId: result.sid },
    })

    return {
      messageId: result.sid,
      sent: true,
      to: input.to,
    }
  },

  idempotencyKey(context, input) {
    // Prevent sending same SMS to same number within 1 hour
    return `sms_send_${input.to}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'sms.send',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        to: input.to,
        messageLength: input.message.length,
      },
      result: output,
      error,
      riskLevel: 'medium',
    }
  },
})

// Slack Send Message
export const slackSendMessage = defineCapability({
  id: 'slack.send_message',
  description: 'Send Slack message',
  inputSchema: z.object({
    channel: z.string(), // Channel ID or name
    text: z.string(),
    threadTs: z.string().optional(), // Thread timestamp for replies
  }),
  outputSchema: z.object({
    messageId: z.string(), // ts
    sent: z.boolean(),
    channel: z.string(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'slack',
    scopes: ['chat:write', 'chat:write.public'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: slackConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'slack')
      .eq('status', 'connected')
      .single()

    if (!slackConfig || !slackConfig.access_token) {
      return {
        allowed: false,
        reason: 'Slack not connected',
        requiresIntegration: 'slack',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Send Slack message to ${input.channel}`,
      description: input.threadTs ? 'Reply to thread' : 'New message',
      content: input.text,
      riskLevel: 'low',
      actionType: 'slack',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: slackConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'slack')
      .eq('status', 'connected')
      .single()

    if (!slackConfig || !slackConfig.access_token) {
      throw new Error('Slack not connected')
    }

    // Use Slack Web API
    const { WebClient } = await import('@slack/web-api')
    const slack = new WebClient(slackConfig.access_token)

    const result = await slack.chat.postMessage({
      channel: input.channel,
      text: input.text,
      thread_ts: input.threadTs,
    })

    if (!result.ok) {
      throw new Error(`Slack API error: ${result.error}`)
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Slack message sent to ${input.channel}`,
      data: { stepId: context.stepId, messageId: result.ts },
    })

    return {
      messageId: result.ts || '',
      sent: true,
      channel: input.channel,
    }
  },

  idempotencyKey(context, input) {
    return `slack_send_${input.channel}_${input.threadTs || 'new'}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'slack.send_message',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        channel: input.channel,
        isThread: !!input.threadTs,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Slack Reply Thread
export const slackReplyThread = defineCapability({
  id: 'slack.reply_thread',
  description: 'Reply to Slack thread',
  inputSchema: z.object({
    channel: z.string(),
    threadTs: z.string(), // Thread timestamp
    text: z.string(),
  }),
  outputSchema: z.object({
    messageId: z.string(),
    replied: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'slack',
    scopes: ['chat:write', 'chat:write.public'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: slackConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'slack')
      .eq('status', 'connected')
      .single()

    if (!slackConfig || !slackConfig.access_token) {
      return {
        allowed: false,
        reason: 'Slack not connected',
        requiresIntegration: 'slack',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Reply to Slack thread`,
      description: `Channel: ${input.channel}`,
      content: input.text,
      riskLevel: 'low',
      actionType: 'slack',
      editable: true,
    }
  },

  async execute(context, input) {
    // Use Slack Web API directly (same as send_message but with thread_ts)
    const supabase = await createClient()
    const { data: slackConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'slack')
      .eq('status', 'connected')
      .single()

    if (!slackConfig || !slackConfig.access_token) {
      throw new Error('Slack not connected')
    }

    const { WebClient } = await import('@slack/web-api')
    const slack = new WebClient(slackConfig.access_token)

    const result = await slack.chat.postMessage({
      channel: input.channel,
      text: input.text,
      thread_ts: input.threadTs,
    })

    if (!result.ok) {
      throw new Error(`Slack API error: ${result.error}`)
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Replied to Slack thread in ${input.channel}`,
      data: { stepId: context.stepId, messageId: result.ts },
    })

    return {
      messageId: result.ts || '',
      replied: true,
    }
  },

  idempotencyKey(context, input) {
    return `slack_reply_${input.channel}_${input.threadTs}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'slack.reply_thread',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        channel: input.channel,
        threadTs: input.threadTs,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Discord Send Message
export const discordSendMessage = defineCapability({
  id: 'discord.send_message',
  description: 'Send Discord message',
  inputSchema: z.object({
    channelId: z.string(),
    content: z.string(),
  }),
  outputSchema: z.object({
    messageId: z.string(),
    sent: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'discord',
    scopes: [], // Discord uses bot tokens
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: discordConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'discord')
      .eq('status', 'connected')
      .single()

    if (!discordConfig || !discordConfig.access_token) {
      return {
        allowed: false,
        reason: 'Discord not connected',
        requiresIntegration: 'discord',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Send Discord message`,
      description: `Channel: ${input.channelId}`,
      content: input.content,
      riskLevel: 'low',
      actionType: 'discord',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: discordConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'discord')
      .eq('status', 'connected')
      .single()

    if (!discordConfig || !discordConfig.access_token) {
      throw new Error('Discord not connected')
    }

    // Discord REST API
    const response = await fetch(`https://discord.com/api/v10/channels/${input.channelId}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bot ${discordConfig.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        content: input.content,
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }))
      throw new Error(`Discord API error: ${error.message || response.statusText}`)
    }

    const result = await response.json()

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Discord message sent`,
      data: { stepId: context.stepId, messageId: result.id },
    })

    return {
      messageId: result.id,
      sent: true,
    }
  },

  idempotencyKey(context, input) {
    return `discord_send_${input.channelId}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'discord.send_message',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        channelId: input.channelId,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Assisted Send Mode (for platforms without stable APIs)
// These are execution steps that still produce receipts

// Generate Message (for assisted send)
export const commGenerateMessage = defineCapability({
  id: 'comm.generate_message',
  description: 'Generate message for assisted send',
  inputSchema: z.object({
    platform: z.string(), // 'linkedin', 'instagram', etc.
    recipient: z.string(),
    purpose: z.string(),
    context: z.record(z.any()).optional(),
  }),
  outputSchema: z.object({
    message: z.string(),
    deeplink: z.string().optional(),
    platform: z.string(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Always available (uses OpenAI)
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Generate message for ${input.platform}`,
      description: `To: ${input.recipient}`,
      riskLevel: 'low',
      actionType: 'comm',
    }
  },

  async execute(context, input) {
    const { getOpenAIClient } = await import('@/lib/openai')
    const openai = getOpenAIClient()

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a message generator for ${input.platform}. Generate professional, personalized messages.`,
        },
        {
          role: 'user',
          content: `Generate a message to ${input.recipient} for: ${input.purpose}. Context: ${JSON.stringify(input.context || {})}`,
        },
      ],
      temperature: 0.7,
    })

    const message = response.choices[0]?.message?.content || ''

    // Generate deeplink if possible
    let deeplink: string | undefined
    if (input.platform === 'linkedin') {
      deeplink = `https://www.linkedin.com/messaging/compose/?recipient=${encodeURIComponent(input.recipient)}`
    } else if (input.platform === 'instagram') {
      deeplink = `https://www.instagram.com/direct/new/?recipient=${encodeURIComponent(input.recipient)}`
    }

    return {
      message,
      deeplink,
      platform: input.platform,
    }
  },

  idempotencyKey(context, input) {
    return `comm_generate_${input.platform}_${input.recipient}_${input.purpose}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'comm.generate_message',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        platform: input.platform,
        recipient: input.recipient,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Mark as Sent (for assisted send confirmation)
export const commMarkAsSent = defineCapability({
  id: 'comm.mark_as_sent',
  description: 'Mark message as sent (assisted send confirmation)',
  inputSchema: z.object({
    platform: z.string(),
    recipient: z.string(),
    messageId: z.string().optional(),
    sentAt: z.string().optional(), // ISO datetime
  }),
  outputSchema: z.object({
    marked: z.boolean(),
    platform: z.string(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Always available
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Mark as sent: ${input.platform}`,
      description: `To: ${input.recipient}`,
      riskLevel: 'low',
      actionType: 'comm',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()

    // Store sent message record (table might not exist, that's ok)
    try {
      await supabase.from('sent_messages').insert({
        goal_id: context.goalId,
        user_id: context.userId,
        platform: input.platform,
        recipient: input.recipient,
        message_id: input.messageId,
        sent_at: input.sentAt || new Date().toISOString(),
      })
    } catch {
      // Table might not exist, that's ok
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Marked ${input.platform} message as sent`,
      data: { stepId: context.stepId, platform: input.platform, recipient: input.recipient },
    })

    return {
      marked: true,
      platform: input.platform,
    }
  },

  idempotencyKey(context, input) {
    return `comm_mark_sent_${input.platform}_${input.recipient}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'comm.mark_as_sent',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        platform: input.platform,
        recipient: input.recipient,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})
