/**
 * Zoom Connector
 * 
 * Native connector for Zoom operations:
 * - Meeting creation and management
 * - Meeting listing and details
 * - OAuth 2.0 authentication
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorCapability, ConnectorProof } from '../types'
import { createClient } from '@/lib/supabase/server'

export class ZoomConnector extends OAuthConnector {
  constructor() {
    super(
      'zoom',
      'Zoom',
      'Video meetings and webinars',
      {
        provider: 'zoom',
        scopes: [
          'meeting:write',
          'meeting:read',
          'user:read',
        ],
        clientId: process.env.ZOOM_CLIENT_ID || '',
        clientSecret: process.env.ZOOM_CLIENT_SECRET || '',
        redirectUri: process.env.ZOOM_REDIRECT_URI || '',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return this.getCapabilities()
  }

  private getCapabilities(): ConnectorCapability[] {
    return [
      // Meeting capabilities
      {
        id: 'create_meeting',
        name: 'Create Meeting',
        description: 'Create a new Zoom meeting',
        inputSchema: {
          type: 'object',
          properties: {
            topic: { type: 'string', description: 'Meeting topic/subject' },
            start_time: { type: 'string', format: 'date-time', description: 'Start time (ISO 8601)' },
            duration: { type: 'number', description: 'Duration in minutes' },
            timezone: { type: 'string', description: 'Timezone (e.g., America/New_York)' },
            type: { type: 'number', enum: [1, 2, 3, 8], description: 'Meeting type: 1=Instant, 2=Scheduled, 3=Recurring, 8=RecurringNoFixed' },
            password: { type: 'string', description: 'Meeting password (optional)' },
            settings: {
              type: 'object',
              properties: {
                host_video: { type: 'boolean', description: 'Start with host video on' },
                participant_video: { type: 'boolean', description: 'Start with participant video on' },
                join_before_host: { type: 'boolean', description: 'Allow participants to join before host' },
                mute_upon_entry: { type: 'boolean', description: 'Mute participants upon entry' },
                waiting_room: { type: 'boolean', description: 'Enable waiting room' },
                recording: { type: 'boolean', description: 'Enable recording' },
              },
            },
            attendees: { type: 'array', items: { type: 'string' }, description: 'Email addresses to invite' },
          },
          required: ['topic'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            meeting_id: { type: 'number' },
            join_url: { type: 'string' },
            start_url: { type: 'string' },
            password: { type: 'string' },
            topic: { type: 'string' },
            start_time: { type: 'string' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: true,
      },
      {
        id: 'list_meetings',
        name: 'List Meetings',
        description: 'List user\'s meetings',
        inputSchema: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['scheduled', 'live', 'upcoming', 'previous'], description: 'Filter by meeting type' },
            from: { type: 'string', format: 'date-time', description: 'Start date filter' },
            to: { type: 'string', format: 'date-time', description: 'End date filter' },
            page_size: { type: 'number', default: 30, description: 'Number of results per page' },
            next_page_token: { type: 'string', description: 'Pagination token' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            meetings: { type: 'array', items: { type: 'object' } },
            page_count: { type: 'number' },
            page_size: { type: 'number' },
            total_records: { type: 'number' },
            next_page_token: { type: 'string' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'update_meeting',
        name: 'Update Meeting',
        description: 'Update an existing meeting',
        inputSchema: {
          type: 'object',
          properties: {
            meeting_id: { type: 'number', description: 'Zoom meeting ID' },
            topic: { type: 'string', description: 'New topic (optional)' },
            start_time: { type: 'string', format: 'date-time', description: 'New start time (optional)' },
            duration: { type: 'number', description: 'New duration in minutes (optional)' },
            timezone: { type: 'string', description: 'New timezone (optional)' },
            settings: {
              type: 'object',
              properties: {
                host_video: { type: 'boolean' },
                participant_video: { type: 'boolean' },
                join_before_host: { type: 'boolean' },
                mute_upon_entry: { type: 'boolean' },
                waiting_room: { type: 'boolean' },
                recording: { type: 'boolean' },
              },
            },
            attendees: { type: 'array', items: { type: 'string' }, description: 'Add attendees (emails)' },
          },
          required: ['meeting_id'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            meeting_id: { type: 'number' },
            join_url: { type: 'string' },
            start_url: { type: 'string' },
            updated: { type: 'boolean' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: true,
      },
      {
        id: 'delete_meeting',
        name: 'Delete Meeting',
        description: 'Cancel/delete a scheduled meeting',
        inputSchema: {
          type: 'object',
          properties: {
            meeting_id: { type: 'number', description: 'Zoom meeting ID' },
            occurrence_id: { type: 'string', description: 'Occurrence ID for recurring meetings (optional)' },
            notify_attendees: { type: 'boolean', default: true, description: 'Notify attendees of cancellation' },
          },
          required: ['meeting_id'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            meeting_id: { type: 'number' },
            deleted: { type: 'boolean' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
      {
        id: 'get_meeting',
        name: 'Get Meeting Details',
        description: 'Get details of a specific meeting',
        inputSchema: {
          type: 'object',
          properties: {
            meeting_id: { type: 'number', description: 'Zoom meeting ID' },
            occurrence_id: { type: 'string', description: 'Occurrence ID for recurring meetings (optional)' },
          },
          required: ['meeting_id'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            meeting_id: { type: 'number' },
            topic: { type: 'string' },
            start_time: { type: 'string' },
            duration: { type: 'number' },
            timezone: { type: 'string' },
            join_url: { type: 'string' },
            start_url: { type: 'string' },
            password: { type: 'string' },
            settings: { type: 'object' },
            attendees: { type: 'array' },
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
      throw new Error('Zoom not connected. Please connect in account settings.')
    }

    const apiBaseUrl = 'https://api.zoom.us/v2'

    switch (action) {
      case 'create_meeting':
        return this.createMeeting(apiBaseUrl, accessToken, payload)
      case 'list_meetings':
        return this.listMeetings(apiBaseUrl, accessToken, payload)
      case 'update_meeting':
        return this.updateMeeting(apiBaseUrl, accessToken, payload)
      case 'delete_meeting':
        return this.deleteMeeting(apiBaseUrl, accessToken, payload)
      case 'get_meeting':
        return this.getMeeting(apiBaseUrl, accessToken, payload)
      default:
        throw new Error(`Action ${action} not implemented for Zoom`)
    }
  }

  private async getAccessToken(userId: string): Promise<string | null> {
    const supabase = await createClient()
    const { data } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'zoom')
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
      // Zoom uses basic auth for token refresh
      const credentials = Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString('base64')
      
      const response = await fetch('https://zoom.us/oauth/token', {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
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
        .eq('provider', 'zoom')

      return data.access_token
    } catch (error) {
      console.error('Failed to refresh Zoom token:', error)
      return null
    }
  }

  private async createMeeting(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const meetingData: any = {
      topic: payload.topic,
      type: payload.type || 2, // Default to scheduled meeting
      settings: {
        host_video: payload.settings?.host_video ?? true,
        participant_video: payload.settings?.participant_video ?? true,
        join_before_host: payload.settings?.join_before_host ?? false,
        mute_upon_entry: payload.settings?.mute_upon_entry ?? false,
        waiting_room: payload.settings?.waiting_room ?? false,
        ...payload.settings,
      },
    }

    if (payload.start_time) {
      meetingData.start_time = payload.start_time
    }
    if (payload.duration) {
      meetingData.duration = payload.duration
    }
    if (payload.timezone) {
      meetingData.timezone = payload.timezone
    }
    if (payload.password) {
      meetingData.password = payload.password
    }

    const response = await fetch(`${apiBaseUrl}/users/me/meetings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(meetingData),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create meeting: ${error.message || response.statusText}`)
    }

    const result = await response.json()

    // If attendees provided, send invites (Zoom doesn't have direct invite API, but we can note it)
    if (payload.attendees && payload.attendees.length > 0) {
      // Note: Zoom doesn't have a direct API to invite attendees during creation
      // Attendees would need to be invited via email separately or added to calendar event
    }

    return {
      meeting_id: result.id,
      join_url: result.join_url,
      start_url: result.start_url,
      password: result.password,
      topic: result.topic,
      start_time: result.start_time,
    }
  }

  private async listMeetings(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const type = payload.type || 'scheduled'
    const pageSize = payload.page_size || 30
    const nextPageToken = payload.next_page_token || ''
    
    let url = `${apiBaseUrl}/users/me/meetings?type=${type}&page_size=${pageSize}`
    if (nextPageToken) {
      url += `&next_page_token=${nextPageToken}`
    }
    if (payload.from) {
      url += `&from=${encodeURIComponent(payload.from)}`
    }
    if (payload.to) {
      url += `&to=${encodeURIComponent(payload.to)}`
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list meetings: ${response.statusText}`)
    }

    const result = await response.json()
    return {
      meetings: result.meetings || [],
      page_count: result.page_count || 0,
      page_size: result.page_size || pageSize,
      total_records: result.total_records || 0,
      next_page_token: result.next_page_token || '',
    }
  }

  private async updateMeeting(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const meetingId = payload.meeting_id
    const updateData: any = {}

    if (payload.topic) updateData.topic = payload.topic
    if (payload.start_time) updateData.start_time = payload.start_time
    if (payload.duration) updateData.duration = payload.duration
    if (payload.timezone) updateData.timezone = payload.timezone
    if (payload.settings) updateData.settings = payload.settings

    const response = await fetch(`${apiBaseUrl}/meetings/${meetingId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updateData),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to update meeting: ${error.message || response.statusText}`)
    }

    // Get updated meeting details
    const meetingDetails = await this.getMeeting(apiBaseUrl, accessToken, { meeting_id: meetingId })

    return {
      meeting_id: meetingId,
      join_url: meetingDetails.join_url,
      start_url: meetingDetails.start_url,
      updated: true,
    }
  }

  private async deleteMeeting(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const meetingId = payload.meeting_id
    let url = `${apiBaseUrl}/meetings/${meetingId}`
    
    if (payload.occurrence_id) {
      url += `?occurrence_id=${payload.occurrence_id}`
    }
    if (payload.notify_attendees !== undefined) {
      url += `${payload.occurrence_id ? '&' : '?'}schedule_for_reminder=${payload.notify_attendees}`
    }

    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok && response.status !== 204) {
      const error = await response.json().catch(() => ({ message: response.statusText }))
      throw new Error(`Failed to delete meeting: ${error.message || response.statusText}`)
    }

    return {
      meeting_id: meetingId,
      deleted: true,
    }
  }

  private async getMeeting(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const meetingId = payload.meeting_id
    let url = `${apiBaseUrl}/meetings/${meetingId}`
    
    if (payload.occurrence_id) {
      url += `?occurrence_id=${payload.occurrence_id}`
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to get meeting: ${error.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      meeting_id: result.id,
      topic: result.topic,
      start_time: result.start_time,
      duration: result.duration,
      timezone: result.timezone,
      join_url: result.join_url,
      start_url: result.start_url,
      password: result.password,
      settings: result.settings,
      attendees: result.attendees || [],
    }
  }

  async runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }> {
    try {
      const result = await this.executeProviderAction(userId, action, payload)
      
      // Generate proof bundle
      const proof = this.generateProof(
        `zoom_${action}_${Date.now()}`,
        action,
        payload,
        result,
        result.meeting_id?.toString() || result.id?.toString(),
        result.join_url || result.start_url
      )

      return { success: true, result, proof }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }
}
