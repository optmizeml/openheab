/**
 * Gmail Connector
 * 
 * Email operations via Gmail API
 * Uses Google OAuth and Gmail API
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorActionResult, ConnectorCapability } from '../types'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'

export class GmailConnector extends OAuthConnector {
  constructor() {
    super(
      'gmail',
      'Gmail',
      'Email: Send, Read, Manage emails',
      {
        provider: 'google', // Gmail uses Google OAuth
        scopes: ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/gmail.readonly'],
        clientId: process.env.GOOGLE_CLIENT_ID || '',
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
        redirectUri: process.env.GOOGLE_REDIRECT_URI || '',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return [
      {
        id: 'gmail:send',
        name: 'Send Email',
        description: 'Send an email via Gmail',
        inputSchema: {
          type: 'object',
          properties: {
            to: { type: 'string', description: 'Recipient email address' },
            subject: { type: 'string', description: 'Email subject' },
            body: { type: 'string', description: 'Email body (HTML or plain text)' },
            cc: { type: 'array', items: { type: 'string' }, description: 'CC recipients' },
            bcc: { type: 'array', items: { type: 'string' }, description: 'BCC recipients' },
          },
          required: ['to', 'subject', 'body'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            messageId: { type: 'string' },
            threadId: { type: 'string' },
          },
        },
        riskLevel: 'medium' as const,
        requiresApproval: false,
      },
      {
        id: 'gmail:read',
        name: 'Read Emails',
        description: 'Read emails from inbox',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Gmail search query' },
            maxResults: { type: 'number', default: 10 },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            messages: { type: 'array' },
          },
        },
        riskLevel: 'low' as const,
        requiresApproval: false,
      },
    ]
  }

  protected async executeProviderAction(
    userId: string,
    action: string,
    payload: any
  ): Promise<any> {
    const oauth2Client = await getGoogleOAuthClient(userId)
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    switch (action) {
      case 'gmail:send':
        return await this.sendEmail(gmail, payload)
      case 'gmail:read':
        return await this.readEmails(gmail, payload)
      default:
        throw new Error(`Unknown action: ${action}`)
    }
  }

  private async sendEmail(
    gmail: any,
    params: {
      to: string
      subject: string
      body: string
      cc?: string[]
      bcc?: string[]
    }
  ): Promise<ConnectorActionResult> {
    // Create email message
    const messageParts = [
      `To: ${params.to}`,
      `Subject: ${params.subject}`,
      'Content-Type: text/html; charset=utf-8',
      '',
      params.body,
    ]

    if (params.cc && params.cc.length > 0) {
      messageParts.splice(2, 0, `Cc: ${params.cc.join(', ')}`)
    }

    if (params.bcc && params.bcc.length > 0) {
      messageParts.splice(3, 0, `Bcc: ${params.bcc.join(', ')}`)
    }

    const rawMessage = messageParts.join('\n')
    const encodedMessage = Buffer.from(rawMessage)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    const response = await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw: encodedMessage,
      },
    })

    return {
      success: true,
      result: {
        messageId: response.data.id,
        threadId: response.data.threadId,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ messageId: response.data.id, threadId: response.data.threadId }),
          timestamp: new Date().toISOString(),
          description: `Email sent to ${params.to}`,
        },
      },
    }
  }

  private async readEmails(
    gmail: any,
    params: {
      query?: string
      maxResults?: number
    }
  ): Promise<ConnectorActionResult> {
    const response = await gmail.users.messages.list({
      userId: 'me',
      q: params.query || '',
      maxResults: params.maxResults || 10,
    })

    const messages = response.data.messages || []
    const messageDetails = await Promise.all(
      messages.map(async (msg: any) => {
        const detail = await gmail.users.messages.get({
          userId: 'me',
          id: msg.id,
        })
        return detail.data
      })
    )

    return {
      success: true,
      result: {
        messages: messageDetails,
      },
    }
  }

  // Note: sendEmail method removed - use executeProviderAction instead
  // This method signature was for backward compatibility but requires userId context
}

export async function getGmailClient(userId: string): Promise<GmailConnector | null> {
  const connector = new GmailConnector()
  const health = await connector.healthCheck(userId)
  return health.healthy ? connector : null
}
