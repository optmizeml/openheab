/**
 * Microsoft 365 Connector (Graph API)
 * 
 * Native connector for Microsoft 365 services:
 * - Outlook (Email)
 * - Calendar
 * - OneDrive
 * - Teams (Messages)
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorCapability, ConnectorProof } from '../types'
import { createClient } from '@/lib/supabase/server'

export class Microsoft365Connector extends OAuthConnector {
  constructor() {
    super(
      'microsoft365',
      'Microsoft 365',
      'Outlook, Calendar, OneDrive, Teams',
      {
        provider: 'microsoft365',
        scopes: [
          'https://graph.microsoft.com/Mail.ReadWrite',
          'https://graph.microsoft.com/Calendars.ReadWrite',
          'https://graph.microsoft.com/Files.ReadWrite',
          'https://graph.microsoft.com/Chat.ReadWrite',
        ],
        clientId: process.env.MICROSOFT_CLIENT_ID || '',
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET || '',
        redirectUri: process.env.MICROSOFT_REDIRECT_URI || '',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return this.getCapabilities()
  }

  private getCapabilities(): ConnectorCapability[] {
    return [
      // Email capabilities
      {
        id: 'send_email',
        name: 'Send Email',
        description: 'Send an email via Outlook',
        inputSchema: {
          type: 'object',
          properties: {
            to: { type: 'array', items: { type: 'string' }, description: 'Recipient email addresses' },
            cc: { type: 'array', items: { type: 'string' }, description: 'CC email addresses' },
            subject: { type: 'string', description: 'Email subject' },
            body: { type: 'string', description: 'Email body (HTML or plain text)' },
            attachments: { type: 'array', items: { type: 'string' }, description: 'Attachment file IDs' },
          },
          required: ['to', 'subject', 'body'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            messageId: { type: 'string' },
            webLink: { type: 'string' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
      {
        id: 'list_emails',
        name: 'List Emails',
        description: 'List emails from inbox',
        inputSchema: {
          type: 'object',
          properties: {
            folder: { type: 'string', default: 'inbox', description: 'Folder to list (inbox, sent, drafts)' },
            filter: { type: 'string', description: 'OData filter query' },
            top: { type: 'number', default: 10, description: 'Number of results' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            value: { type: 'array', items: { type: 'object' } },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      // Calendar capabilities
      {
        id: 'create_event',
        name: 'Create Calendar Event',
        description: 'Create a calendar event',
        inputSchema: {
          type: 'object',
          properties: {
            subject: { type: 'string', description: 'Event subject' },
            start: { type: 'string', format: 'date-time', description: 'Start time (ISO 8601)' },
            end: { type: 'string', format: 'date-time', description: 'End time (ISO 8601)' },
            location: { type: 'string', description: 'Event location' },
            attendees: { type: 'array', items: { type: 'string' }, description: 'Attendee email addresses' },
            body: { type: 'string', description: 'Event body/description' },
          },
          required: ['subject', 'start', 'end'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            webLink: { type: 'string' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: true,
      },
      {
        id: 'list_events',
        name: 'List Calendar Events',
        description: 'List calendar events',
        inputSchema: {
          type: 'object',
          properties: {
            startDateTime: { type: 'string', format: 'date-time', description: 'Start date filter' },
            endDateTime: { type: 'string', format: 'date-time', description: 'End date filter' },
            top: { type: 'number', default: 10, description: 'Number of results' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            value: { type: 'array', items: { type: 'object' } },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      // OneDrive capabilities
      {
        id: 'upload_file',
        name: 'Upload File to OneDrive',
        description: 'Upload a file to OneDrive',
        inputSchema: {
          type: 'object',
          properties: {
            fileName: { type: 'string', description: 'File name' },
            fileContent: { type: 'string', format: 'binary', description: 'File content (base64)' },
            folderPath: { type: 'string', default: '/', description: 'Folder path' },
          },
          required: ['fileName', 'fileContent'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            webUrl: { type: 'string' },
            downloadUrl: { type: 'string' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: false,
      },
      {
        id: 'list_files',
        name: 'List OneDrive Files',
        description: 'List files in OneDrive',
        inputSchema: {
          type: 'object',
          properties: {
            folderPath: { type: 'string', default: '/', description: 'Folder path' },
            filter: { type: 'string', description: 'OData filter query' },
            top: { type: 'number', default: 10, description: 'Number of results' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            value: { type: 'array', items: { type: 'object' } },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
    ]
  }

  protected async executeProviderAction(userId: string, action: string, payload: any): Promise<any> {
    const accessToken = await this.getAccessToken(userId)
    if (!accessToken) {
      throw new Error('Microsoft 365 not connected. Please connect in account settings.')
    }

    const graphApiUrl = 'https://graph.microsoft.com/v1.0'

    switch (action) {
      case 'send_email':
        return this.sendEmail(graphApiUrl, accessToken, payload)
      case 'list_emails':
        return this.listEmails(graphApiUrl, accessToken, payload)
      case 'create_event':
        return this.createEvent(graphApiUrl, accessToken, payload)
      case 'list_events':
        return this.listEvents(graphApiUrl, accessToken, payload)
      case 'upload_file':
        return this.uploadFile(graphApiUrl, accessToken, payload)
      case 'list_files':
        return this.listFiles(graphApiUrl, accessToken, payload)
      default:
        throw new Error(`Action ${action} not implemented for Microsoft 365`)
    }
  }

  private async getAccessToken(userId: string): Promise<string | null> {
    const supabase = await createClient()
    const { data } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'microsoft365')
      .single()

    if (!data || !data.access_token) {
      return null
    }

    // Check if token expired and refresh if needed
    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      const refreshed = await this.refreshToken(userId, data.refresh_token)
      return refreshed || null
    }

    return data.access_token
  }

  private async refreshToken(userId: string, refreshToken: string): Promise<string | null> {
    try {
      const response = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }),
      })

      if (!response.ok) {
        return null
      }

      const data = await response.json()
      const expiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString()

      const supabase = await createClient()
      await supabase
        .from('oauth_connections')
        .update({
          access_token: data.access_token,
          refresh_token: data.refresh_token || refreshToken,
          expires_at: expiresAt,
          last_refreshed_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .eq('provider', 'microsoft365')

      return data.access_token
    } catch (error) {
      console.error('Failed to refresh Microsoft 365 token:', error)
      return null
    }
  }

  private async sendEmail(graphApiUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${graphApiUrl}/me/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          toRecipients: payload.to.map((email: string) => ({ emailAddress: { address: email } })),
          ccRecipients: payload.cc?.map((email: string) => ({ emailAddress: { address: email } })),
          subject: payload.subject,
          body: {
            contentType: payload.body.includes('<') ? 'HTML' : 'Text',
            content: payload.body,
          },
          attachments: payload.attachments?.map((id: string) => ({ '@odata.id': `${graphApiUrl}/me/messages/${id}/attachments` })),
        },
        saveToSentItems: true,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to send email: ${error.error?.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      id: result.id,
      messageId: result.messageId,
      webLink: result.webLink,
    }
  }

  private async listEmails(graphApiUrl: string, accessToken: string, payload: any): Promise<any> {
    const folder = payload.folder || 'inbox'
    const top = payload.top || 10
    const filter = payload.filter ? `&$filter=${encodeURIComponent(payload.filter)}` : ''

    const response = await fetch(`${graphApiUrl}/me/mailFolders/${folder}/messages?$top=${top}${filter}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list emails: ${response.statusText}`)
    }

    return await response.json()
  }

  private async createEvent(graphApiUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${graphApiUrl}/me/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        subject: payload.subject,
        start: {
          dateTime: payload.start,
          timeZone: 'UTC',
        },
        end: {
          dateTime: payload.end,
          timeZone: 'UTC',
        },
        location: payload.location ? { displayName: payload.location } : undefined,
        attendees: payload.attendees?.map((email: string) => ({
          emailAddress: { address: email },
          type: 'required',
        })),
        body: {
          contentType: 'HTML',
          content: payload.body || '',
        },
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create event: ${error.error?.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      id: result.id,
      webLink: result.webLink,
    }
  }

  private async listEvents(graphApiUrl: string, accessToken: string, payload: any): Promise<any> {
    const startDateTime = payload.startDateTime || new Date().toISOString()
    const endDateTime = payload.endDateTime || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    const top = payload.top || 10

    const response = await fetch(
      `${graphApiUrl}/me/calendar/calendarView?startDateTime=${encodeURIComponent(startDateTime)}&endDateTime=${encodeURIComponent(endDateTime)}&$top=${top}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Failed to list events: ${response.statusText}`)
    }

    return await response.json()
  }

  private async uploadFile(graphApiUrl: string, accessToken: string, payload: any): Promise<any> {
    const folderPath = payload.folderPath || '/'
    const fileName = payload.fileName
    const fileContent = Buffer.from(payload.fileContent, 'base64')

    // Upload to OneDrive
    const response = await fetch(`${graphApiUrl}/me/drive/root:${folderPath}/${fileName}:/content`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/octet-stream',
      },
      body: fileContent,
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to upload file: ${error.error?.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      id: result.id,
      webUrl: result.webUrl,
      downloadUrl: result['@microsoft.graph.downloadUrl'],
    }
  }

  private async listFiles(graphApiUrl: string, accessToken: string, payload: any): Promise<any> {
    const folderPath = payload.folderPath || '/'
    const top = payload.top || 10
    const filter = payload.filter ? `&$filter=${encodeURIComponent(payload.filter)}` : ''

    const response = await fetch(`${graphApiUrl}/me/drive/root:${folderPath}/children?$top=${top}${filter}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list files: ${response.statusText}`)
    }

    return await response.json()
  }

  async runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }> {
    try {
      const result = await this.executeProviderAction(userId, action, payload)
      const proof = this.generateProof(
        `m365_${action}_${Date.now()}`,
        action,
        payload,
        result,
        result.id,
        result.webLink || result.webUrl
      )

      return { success: true, result, proof }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }
}
