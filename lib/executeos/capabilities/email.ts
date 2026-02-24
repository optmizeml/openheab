/**
 * Email Capabilities
 * Real Gmail execution capabilities
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { canExecuteEmail } from '../plans'
import { createClient } from '@/lib/supabase/server'

// Email Send
export const emailSend = defineCapability({
  id: 'email.send',
  description: 'Send email',
  inputSchema: z.object({
    to: z.string().email(),
    subject: z.string(),
    body: z.string(),
    cc: z.array(z.string().email()).optional(),
    bcc: z.array(z.string().email()).optional(),
  }),
  outputSchema: z.object({
    messageId: z.string(),
    threadId: z.string().optional(),
    sent: z.boolean(),
    to: z.string(),
  }),
  riskLevel: 'medium',
  requires: [{
    provider: 'gmail',
    scopes: ['https://www.googleapis.com/auth/gmail.send'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const emailCheck = await canExecuteEmail(context.userId)
    if (!emailCheck.allowed) {
      return {
        allowed: false,
        reason: emailCheck.reason,
        requiresUpgrade: true,
        planTier: emailCheck.plan.planTier,
        capExceeded: {
          type: 'email',
          current: emailCheck.current.emailCount,
          limit: emailCheck.plan.dailyEmailCap,
        },
      }
    }

    const supabase = await createClient()
    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'google')
      .eq('status', 'connected')
      .single()

    if (!oauth || !oauth.refresh_token) {
      return {
        allowed: false,
        reason: 'Gmail not connected',
        requiresIntegration: 'gmail',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Send email to ${input.to}`,
      description: `Subject: ${input.subject}`,
      recipient: input.to,
      subject: input.subject,
      content: input.body,
      riskLevel: 'medium',
      actionType: 'email',
      editable: true,
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Gmail not connected')
    }

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    const rawMessage = [
      `To: ${input.to}`,
      input.cc ? `Cc: ${input.cc.join(', ')}` : '',
      input.bcc ? `Bcc: ${input.bcc.join(', ')}` : '',
      `Subject: ${input.subject}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      input.body,
    ].filter(Boolean).join('\n')

    const encodedMessage = Buffer.from(rawMessage)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    const sendResult = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw: encodedMessage },
    })

    const messageId = sendResult.data?.id || ''
    const threadId = sendResult.data?.threadId || ''

    // Store sent email
    const supabase = await createClient()
    await supabase.from('sent_emails').insert({
      goal_id: context.goalId,
      user_id: context.userId,
      to_email: input.to,
      subject: input.subject,
      body: input.body,
      gmail_message_id: messageId,
      gmail_thread_id: threadId,
      sent_at: new Date().toISOString(),
    })

    return {
      messageId,
      threadId,
      sent: true,
      to: input.to,
    }
  },

  idempotencyKey(context, input) {
    // Prevent sending same email to same recipient within 24h
    return `email_send_${context.userId}_${input.to}_${input.subject}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'email.send',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        to: input.to,
        subject: input.subject,
      },
      result: output ? {
        messageId: output.messageId,
        sent: output.sent,
      } : undefined,
      error,
      riskLevel: 'medium',
    }
  },
})

// Email Draft
export const emailDraft = defineCapability({
  id: 'email.draft',
  description: 'Draft email',
  inputSchema: z.object({
    recipient: z.string(),
    purpose: z.string(),
    context: z.record(z.any()).optional(),
  }),
  outputSchema: z.object({
    subject: z.string(),
    body: z.string(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Always available (uses OpenAI)
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Draft email to ${input.recipient}`,
      description: `Purpose: ${input.purpose}`,
      recipient: input.recipient,
      riskLevel: 'low',
      actionType: 'email',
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
          content: 'You are an expert email writer. Draft professional, personalized emails.',
        },
        {
          role: 'user',
          content: `Draft an email to ${input.recipient} for: ${input.purpose}. Context: ${JSON.stringify(input.context || {})}`,
        },
      ],
      temperature: 0.7,
    })

    const draft = response.choices[0]?.message?.content || ''
    const lines = draft.split('\n')
    const subject = lines.find(l => l.toLowerCase().startsWith('subject:'))?.replace(/^subject:\s*/i, '') || 'No Subject'
    const body = draft.replace(/^subject:.*$/gmi, '').trim()

    return { subject, body }
  },

  idempotencyKey(context, input) {
    return `email_draft_${input.recipient}_${input.purpose}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'email.draft',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        recipient: input.recipient,
        purpose: input.purpose,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})
