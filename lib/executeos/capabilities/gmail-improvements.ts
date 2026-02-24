/**
 * Gmail Improvements
 * Phase 1: Office Work Pack
 * Additional Gmail capabilities beyond basic send
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { createClient } from '@/lib/supabase/server'
import { canExecuteEmail } from '../plans'

// Email Reply in Thread
export const emailReplyInThread = defineCapability({
  id: 'email.reply_in_thread',
  description: 'Reply to email thread',
  inputSchema: z.object({
    threadId: z.string(),
    body: z.string(),
    replyAll: z.boolean().optional(),
  }),
  outputSchema: z.object({
    messageId: z.string(),
    threadId: z.string(),
    replied: z.boolean(),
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
      title: `Reply to thread: ${input.threadId}`,
      description: input.replyAll ? 'Reply all' : 'Reply',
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

    // Get thread to find original message
    const thread = await gmail.users.threads.get({
      userId: 'me',
      id: input.threadId,
    })

    const originalMessage = thread.data.messages?.[0]
    if (!originalMessage) {
      throw new Error('Thread not found')
    }

    // Get original message headers
    const headers = originalMessage.payload?.headers || []
    const toHeader = headers.find(h => h.name?.toLowerCase() === 'from')?.value || ''
    const subjectHeader = headers.find(h => h.name?.toLowerCase() === 'subject')?.value || 'Re: '

    // Build reply headers
    const replyTo = input.replyAll 
      ? [
          toHeader,
          ...(headers.find(h => h.name?.toLowerCase() === 'cc')?.value?.split(',').map(e => e.trim()) || []),
        ].join(', ')
      : toHeader

    const rawMessage = [
      `To: ${replyTo}`,
      `Subject: ${subjectHeader.startsWith('Re:') ? subjectHeader : `Re: ${subjectHeader}`}`,
      `In-Reply-To: ${originalMessage.id}`,
      `References: ${originalMessage.id}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      input.body,
    ].join('\n')

    const encodedMessage = Buffer.from(rawMessage)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    const sendResult = await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw: encodedMessage,
        threadId: input.threadId,
      },
    })

    return {
      messageId: sendResult.data?.id || '',
      threadId: input.threadId,
      replied: true,
    }
  },

  idempotencyKey(context, input) {
    return `email_reply_${input.threadId}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'email.reply_in_thread',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        threadId: input.threadId,
        replyAll: input.replyAll || false,
      },
      result: output,
      error,
      riskLevel: 'medium',
    }
  },
})

// Email Label Thread
export const emailLabelThread = defineCapability({
  id: 'email.label_thread',
  description: 'Add/remove labels from thread',
  inputSchema: z.object({
    threadId: z.string(),
    labelIds: z.array(z.string()),
    action: z.enum(['add', 'remove']),
  }),
  outputSchema: z.object({
    threadId: z.string(),
    labeled: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'gmail',
    scopes: ['https://www.googleapis.com/auth/gmail.modify'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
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
      title: `${input.action === 'add' ? 'Add' : 'Remove'} labels from thread`,
      description: `Labels: ${input.labelIds.join(', ')}`,
      riskLevel: 'low',
      actionType: 'email',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Gmail not connected')
    }

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    // Get thread messages
    const thread = await gmail.users.threads.get({
      userId: 'me',
      id: input.threadId,
    })

    const messageIds = thread.data.messages?.map(m => m.id || '') || []

    if (input.action === 'add') {
      // Add labels to all messages in thread
      for (const messageId of messageIds) {
        await gmail.users.messages.modify({
          userId: 'me',
          id: messageId,
          requestBody: {
            addLabelIds: input.labelIds,
          },
        })
      }
    } else {
      // Remove labels
      for (const messageId of messageIds) {
        await gmail.users.messages.modify({
          userId: 'me',
          id: messageId,
          requestBody: {
            removeLabelIds: input.labelIds,
          },
        })
      }
    }

    return {
      threadId: input.threadId,
      labeled: true,
    }
  },

  idempotencyKey(context, input) {
    return `email_label_${input.threadId}_${input.action}_${input.labelIds.sort().join(',')}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'email.label_thread',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        threadId: input.threadId,
        action: input.action,
        labelCount: input.labelIds.length,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Email Archive Thread
export const emailArchiveThread = defineCapability({
  id: 'email.archive_thread',
  description: 'Archive email thread',
  inputSchema: z.object({
    threadId: z.string(),
  }),
  outputSchema: z.object({
    threadId: z.string(),
    archived: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'gmail',
    scopes: ['https://www.googleapis.com/auth/gmail.modify'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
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
      title: `Archive thread: ${input.threadId}`,
      description: 'Remove from inbox',
      riskLevel: 'low',
      actionType: 'email',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Gmail not connected')
    }

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    // Get thread messages
    const thread = await gmail.users.threads.get({
      userId: 'me',
      id: input.threadId,
    })

    const messageIds = thread.data.messages?.map(m => m.id || '') || []

    // Remove INBOX label from all messages
    for (const messageId of messageIds) {
      await gmail.users.messages.modify({
        userId: 'me',
        id: messageId,
        requestBody: {
          removeLabelIds: ['INBOX'],
        },
      })
    }

    return {
      threadId: input.threadId,
      archived: true,
    }
  },

  idempotencyKey(context, input) {
    return `email_archive_${input.threadId}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'email.archive_thread',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        threadId: input.threadId,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Email Mark Read/Unread
export const emailMarkReadUnread = defineCapability({
  id: 'email.mark_read_unread',
  description: 'Mark thread as read or unread',
  inputSchema: z.object({
    threadId: z.string(),
    read: z.boolean(),
  }),
  outputSchema: z.object({
    threadId: z.string(),
    marked: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'gmail',
    scopes: ['https://www.googleapis.com/auth/gmail.modify'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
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
      title: `Mark thread as ${input.read ? 'read' : 'unread'}`,
      description: `Thread: ${input.threadId}`,
      riskLevel: 'low',
      actionType: 'email',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Gmail not connected')
    }

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    // Get thread messages
    const thread = await gmail.users.threads.get({
      userId: 'me',
      id: input.threadId,
    })

    const messageIds = thread.data.messages?.map(m => m.id || '') || []

    if (input.read) {
      // Remove UNREAD label
      for (const messageId of messageIds) {
        await gmail.users.messages.modify({
          userId: 'me',
          id: messageId,
          requestBody: {
            removeLabelIds: ['UNREAD'],
          },
        })
      }
    } else {
      // Add UNREAD label
      for (const messageId of messageIds) {
        await gmail.users.messages.modify({
          userId: 'me',
          id: messageId,
          requestBody: {
            addLabelIds: ['UNREAD'],
          },
        })
      }
    }

    return {
      threadId: input.threadId,
      marked: true,
    }
  },

  idempotencyKey(context, input) {
    return `email_mark_${input.threadId}_${input.read ? 'read' : 'unread'}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'email.mark_read_unread',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        threadId: input.threadId,
        read: input.read,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Email Search Threads
export const emailSearchThreads = defineCapability({
  id: 'email.search_threads',
  description: 'Search for email threads',
  inputSchema: z.object({
    query: z.string(), // Gmail search syntax
    maxResults: z.number().optional(),
  }),
  outputSchema: z.object({
    threads: z.array(z.object({
      threadId: z.string(),
      subject: z.string().optional(),
      snippet: z.string().optional(),
    })),
    found: z.number(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'gmail',
    scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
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
      title: `Search emails: ${input.query}`,
      description: `Max results: ${input.maxResults || 10}`,
      riskLevel: 'low',
      actionType: 'email',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Gmail not connected')
    }

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    const result = await gmail.users.messages.list({
      userId: 'me',
      q: input.query,
      maxResults: input.maxResults || 10,
    })

    const messageIds = result.data.messages?.map(m => m.id || '') || []
    const threads: Array<{ threadId: string; subject?: string; snippet?: string }> = []

    // Get thread details
    for (const messageId of messageIds) {
      const message = await gmail.users.messages.get({
        userId: 'me',
        id: messageId,
      })

      const headers = message.data.payload?.headers || []
      const subject = headers.find(h => h.name?.toLowerCase() === 'subject')?.value || undefined

      const threadId = message.data.threadId || ''
      if (threadId) {
        threads.push({
          threadId,
          subject: subject || undefined,
          snippet: message.data.snippet || undefined,
        })
      }
    }

    // Dedupe by threadId
    const uniqueThreads = Array.from(
      new Map(threads.map(t => [t.threadId, t])).values()
    )

    return {
      threads: uniqueThreads,
      found: uniqueThreads.length,
    }
  },

  idempotencyKey(context, input) {
    return `email_search_${input.query}_${input.maxResults || 10}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'email.search_threads',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        query: input.query,
        maxResults: input.maxResults,
      },
      result: output ? {
        found: output.found,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
