/**
 * Google Calendar Capabilities
 * Phase 1: Office Work Pack
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { createClient } from '@/lib/supabase/server'

// Calendar Create Event
export const calendarCreateEvent = defineCapability({
  id: 'calendar.create_event',
  description: 'Create calendar event',
  inputSchema: z.object({
    title: z.string(),
    startTime: z.string(), // ISO datetime
    endTime: z.string(), // ISO datetime
    description: z.string().optional(),
    location: z.string().optional(),
    attendees: z.array(z.string().email()).optional(),
  }),
  outputSchema: z.object({
    eventId: z.string(),
    calendarId: z.string(),
    htmlLink: z.string().optional(),
    created: z.boolean(),
  }),
  riskLevel: 'medium',
  requires: [{
    provider: 'google_calendar',
    scopes: ['https://www.googleapis.com/auth/calendar.events'],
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
        reason: 'Google Calendar not connected',
        requiresIntegration: 'google_calendar',
        integrationConnected: false,
      }
    }

    // Verify token and scopes
    try {
      const oauth2Client = await getGoogleOAuthClient(context.userId)
      if (!oauth2Client) {
        return {
          allowed: false,
          reason: 'Google Calendar token invalid',
          requiresIntegration: 'google_calendar',
          integrationConnected: false,
        }
      }
    } catch (error) {
      return {
        allowed: false,
        reason: 'Google Calendar connection error',
        requiresIntegration: 'google_calendar',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create calendar event: ${input.title}`,
      description: `${new Date(input.startTime).toLocaleString()} - ${new Date(input.endTime).toLocaleString()}`,
      content: input.description,
      riskLevel: 'medium',
      actionType: 'calendar',
      editable: true,
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Calendar not connected')
    }

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client })

    const event = {
      summary: input.title,
      description: input.description,
      location: input.location,
      start: {
        dateTime: input.startTime,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      end: {
        dateTime: input.endTime,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      attendees: input.attendees?.map(email => ({ email })),
    }

    const result = await calendar.events.insert({
      calendarId: 'primary',
      requestBody: event,
    })

    return {
      eventId: result.data.id || '',
      calendarId: 'primary',
      htmlLink: result.data.htmlLink || undefined,
      created: true,
    }
  },

  idempotencyKey(context, input) {
    // Prevent creating duplicate events (same title + start time within 1 hour)
    const startHour = new Date(input.startTime).getTime() - (new Date(input.startTime).getTime() % (60 * 60 * 1000))
    return `calendar_create_${context.userId}_${input.title}_${startHour}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'calendar.create_event',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        title: input.title,
        startTime: input.startTime,
      },
      result: output ? {
        eventId: output.eventId,
        created: output.created,
      } : undefined,
      error,
      riskLevel: 'medium',
    }
  },
})

// Calendar Update Event
export const calendarUpdateEvent = defineCapability({
  id: 'calendar.update_event',
  description: 'Update calendar event',
  inputSchema: z.object({
    eventId: z.string(),
    title: z.string().optional(),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    description: z.string().optional(),
    location: z.string().optional(),
    attendees: z.array(z.string().email()).optional(),
  }),
  outputSchema: z.object({
    eventId: z.string(),
    updated: z.boolean(),
  }),
  riskLevel: 'medium',
  requires: [{
    provider: 'google_calendar',
    scopes: ['https://www.googleapis.com/auth/calendar.events'],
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
        reason: 'Google Calendar not connected',
        requiresIntegration: 'google_calendar',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Update calendar event: ${input.eventId}`,
      description: input.title ? `New title: ${input.title}` : 'Update event details',
      riskLevel: 'medium',
      actionType: 'calendar',
      editable: true,
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Calendar not connected')
    }

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client })

    // Get existing event
    const existing = await calendar.events.get({
      calendarId: 'primary',
      eventId: input.eventId,
    })

    const updatedEvent = {
      ...existing.data,
      summary: input.title ?? existing.data.summary,
      description: input.description ?? existing.data.description,
      location: input.location ?? existing.data.location,
      start: input.startTime ? {
        dateTime: input.startTime,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      } : existing.data.start,
      end: input.endTime ? {
        dateTime: input.endTime,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      } : existing.data.end,
      attendees: input.attendees ? input.attendees.map(email => ({ email })) : existing.data.attendees,
    }

    await calendar.events.update({
      calendarId: 'primary',
      eventId: input.eventId,
      requestBody: updatedEvent,
    })

    return {
      eventId: input.eventId,
      updated: true,
    }
  },

  idempotencyKey(context, input) {
    return `calendar_update_${input.eventId}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'calendar.update_event',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        eventId: input.eventId,
      },
      result: output,
      error,
      riskLevel: 'medium',
    }
  },
})

// Calendar Cancel Event
export const calendarCancelEvent = defineCapability({
  id: 'calendar.cancel_event',
  description: 'Cancel calendar event',
  inputSchema: z.object({
    eventId: z.string(),
  }),
  outputSchema: z.object({
    eventId: z.string(),
    cancelled: z.boolean(),
  }),
  riskLevel: 'medium',
  requires: [{
    provider: 'google_calendar',
    scopes: ['https://www.googleapis.com/auth/calendar.events'],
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
        reason: 'Google Calendar not connected',
        requiresIntegration: 'google_calendar',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Cancel calendar event: ${input.eventId}`,
      description: 'This will delete the event',
      riskLevel: 'medium',
      actionType: 'calendar',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Calendar not connected')
    }

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client })

    await calendar.events.delete({
      calendarId: 'primary',
      eventId: input.eventId,
    })

    return {
      eventId: input.eventId,
      cancelled: true,
    }
  },

  idempotencyKey(context, input) {
    return `calendar_cancel_${input.eventId}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'calendar.cancel_event',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        eventId: input.eventId,
      },
      result: output,
      error,
      riskLevel: 'medium',
    }
  },
})

// Calendar Find Availability
export const calendarFindAvailability = defineCapability({
  id: 'calendar.find_availability',
  description: 'Find available time slots',
  inputSchema: z.object({
    attendees: z.array(z.string().email()),
    durationMinutes: z.number(),
    timeMin: z.string(), // ISO datetime
    timeMax: z.string(), // ISO datetime
  }),
  outputSchema: z.object({
    availableSlots: z.array(z.object({
      start: z.string(),
      end: z.string(),
    })),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'google_calendar',
    scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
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
        reason: 'Google Calendar not connected',
        requiresIntegration: 'google_calendar',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Find availability for ${input.attendees.length} attendee${input.attendees.length !== 1 ? 's' : ''}`,
      description: `Duration: ${input.durationMinutes} minutes`,
      riskLevel: 'low',
      actionType: 'calendar',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Calendar not connected')
    }

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client })

    const result = await calendar.freebusy.query({
      requestBody: {
        timeMin: input.timeMin,
        timeMax: input.timeMax,
        items: input.attendees.map(email => ({ id: email })),
      },
    })

    // Find free slots (simplified - would need more sophisticated logic)
    const availableSlots: Array<{ start: string; end: string }> = []
    // This is a placeholder - real implementation would analyze busy times
    // and find gaps of at least durationMinutes

    return {
      availableSlots,
    }
  },

  idempotencyKey(context, input) {
    return `calendar_availability_${input.attendees.join(',')}_${input.timeMin}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'calendar.find_availability',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        attendees: input.attendees,
        durationMinutes: input.durationMinutes,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Calendar Invite Attendees
export const calendarInviteAttendees = defineCapability({
  id: 'calendar.invite_attendees',
  description: 'Invite attendees to event',
  inputSchema: z.object({
    eventId: z.string(),
    attendees: z.array(z.string().email()),
  }),
  outputSchema: z.object({
    eventId: z.string(),
    invited: z.number(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'google_calendar',
    scopes: ['https://www.googleapis.com/auth/calendar.events'],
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
        reason: 'Google Calendar not connected',
        requiresIntegration: 'google_calendar',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Invite ${input.attendees.length} attendee${input.attendees.length !== 1 ? 's' : ''} to event`,
      description: input.attendees.join(', '),
      riskLevel: 'low',
      actionType: 'calendar',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Calendar not connected')
    }

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client })

    // Get existing event
    const existing = await calendar.events.get({
      calendarId: 'primary',
      eventId: input.eventId,
    })

    // Add new attendees
    const existingAttendees = (existing.data.attendees || []).map(a => a.email || '')
    const newAttendees = input.attendees.filter(email => !existingAttendees.includes(email))

    const updatedEvent = {
      ...existing.data,
      attendees: [
        ...(existing.data.attendees || []),
        ...newAttendees.map(email => ({ email })),
      ],
    }

    await calendar.events.update({
      calendarId: 'primary',
      eventId: input.eventId,
      requestBody: updatedEvent,
    })

    return {
      eventId: input.eventId,
      invited: newAttendees.length,
    }
  },

  idempotencyKey(context, input) {
    return `calendar_invite_${input.eventId}_${input.attendees.sort().join(',')}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'calendar.invite_attendees',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        eventId: input.eventId,
        attendeeCount: input.attendees.length,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})
