/**
 * Notification Service
 * 
 * Centralized notification system for ExecuteOS
 * Supports: Email, Slack, Push (future), In-app
 */

import { createClient } from '@/lib/supabase/server'
import { sendEmail } from './email-notifications'
import { sendSlackNotification } from './slack-notifications'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

export type NotificationChannel = 'email' | 'slack' | 'push' | 'in_app'
export type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent'
export type NotificationType = 
  | 'value_created'
  | 'input_required'
  | 'risk_incident'
  | 'milestone_reached'
  | 'execution_complete'
  | 'execution_failed'
  | 'approval_request'
  | 'daily_summary'
  | 'task_complete'
  | 'approval_needed'
  | 'execution_started'
  | 'execution_paused'
  | 'goal_complete'
  | 'goal_failed'
  | 'connector_error'
  | 'rate_limit_reached'
  | 'system_alert'

export interface NotificationPreferences {
  userId: string
  channels: {
    email?: boolean
    slack?: boolean
    push?: boolean
    in_app?: boolean
  }
  types: {
    [key in NotificationType]?: {
      enabled: boolean
      channels: NotificationChannel[]
      priority: NotificationPriority
    }
  }
  quietHours?: {
    enabled: boolean
    start: string // HH:mm format
    end: string // HH:mm format
    timezone?: string
  }
}

export interface NotificationPayload {
  userId: string
  type: NotificationType
  title: string
  message: string
  priority?: NotificationPriority
  actionUrl?: string
  actionLabel?: string
  metadata?: Record<string, any>
  channels?: NotificationChannel[] // Override user preferences
}

export interface NotificationResult {
  success: boolean
  channel: NotificationChannel
  messageId?: string
  error?: string
}

/**
 * Get user notification preferences
 */
export async function getUserNotificationPreferences(
  userId: string
): Promise<NotificationPreferences> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('user_preferences')
    .select('notification_preferences')
    .eq('user_id', userId)
    .single()

  if (error || !data) {
    // Return defaults
    return {
      userId,
      channels: {
        email: true,
        slack: false,
        push: false,
        in_app: true,
      },
      types: {
        task_complete: { enabled: true, channels: ['email', 'in_app'], priority: 'medium' },
        approval_needed: { enabled: true, channels: ['email', 'slack', 'in_app'], priority: 'high' },
        execution_started: { enabled: false, channels: ['in_app'], priority: 'low' },
        execution_paused: { enabled: true, channels: ['email', 'in_app'], priority: 'medium' },
        execution_failed: { enabled: true, channels: ['email', 'slack', 'in_app'], priority: 'high' },
        goal_complete: { enabled: true, channels: ['email', 'in_app'], priority: 'medium' },
        goal_failed: { enabled: true, channels: ['email', 'in_app'], priority: 'high' },
        connector_error: { enabled: true, channels: ['email'], priority: 'medium' },
        rate_limit_reached: { enabled: true, channels: ['email', 'in_app'], priority: 'high' },
        system_alert: { enabled: true, channels: ['email', 'slack', 'in_app'], priority: 'urgent' },
      },
    }
  }

  return data.notification_preferences as NotificationPreferences
}

/**
 * Check if notification should be sent (respects quiet hours)
 */
export function shouldSendNotification(
  preferences: NotificationPreferences,
  type: NotificationType
): boolean {
  const typeConfig = preferences.types[type]
  if (!typeConfig || !typeConfig.enabled) {
    return false
  }

  // Check quiet hours
  if (preferences.quietHours?.enabled) {
    const now = new Date()
    const timezone = preferences.quietHours.timezone || 'UTC'
    const currentTime = new Date(now.toLocaleString('en-US', { timeZone: timezone }))
    const currentHour = currentTime.getHours()
    const currentMinute = currentTime.getMinutes()
    const currentTimeMinutes = currentHour * 60 + currentMinute

    const [startHour, startMin] = preferences.quietHours.start.split(':').map(Number)
    const [endHour, endMin] = preferences.quietHours.end.split(':').map(Number)
    const startTimeMinutes = startHour * 60 + startMin
    const endTimeMinutes = endHour * 60 + endMin

    // Handle quiet hours that span midnight
    if (startTimeMinutes > endTimeMinutes) {
      // Quiet hours span midnight (e.g., 22:00 - 08:00)
      if (currentTimeMinutes >= startTimeMinutes || currentTimeMinutes < endTimeMinutes) {
        // Only send urgent notifications during quiet hours
        if (typeConfig.priority !== 'urgent') {
          return false
        }
      }
    } else {
      // Normal quiet hours (e.g., 22:00 - 08:00 next day)
      if (currentTimeMinutes >= startTimeMinutes && currentTimeMinutes < endTimeMinutes) {
        if (typeConfig.priority !== 'urgent') {
          return false
        }
      }
    }
  }

  return true
}

/**
 * Send notification to user
 */
export async function sendNotification(
  payload: NotificationPayload
): Promise<NotificationResult[]> {
  const results: NotificationResult[] = []

  // Get user preferences
  const preferences = await getUserNotificationPreferences(payload.userId)

  // Check if notification should be sent
  if (!shouldSendNotification(preferences, payload.type)) {
    return results
  }

  // Determine channels to use
  const typeConfig = preferences.types[payload.type]
  const channels = payload.channels || typeConfig?.channels || ['email', 'in_app']

  // Send to each channel
  for (const channel of channels) {
    try {
      // Check if channel is enabled for user
      if (!preferences.channels[channel]) {
        continue
      }

      let result: NotificationResult

      switch (channel) {
        case 'email':
          result = await sendEmailNotification(payload, preferences)
          break
        case 'slack':
          result = await sendSlackNotificationToUser(payload, preferences)
          break
        case 'push':
          // TODO: Implement push notifications
          result = { success: false, channel: 'push', error: 'Push notifications not yet implemented' }
          break
        case 'in_app':
          result = await sendInAppNotification(payload)
          break
        default:
          result = { success: false, channel, error: 'Unknown channel' }
      }

      results.push(result)
    } catch (error: any) {
      results.push({
        success: false,
        channel,
        error: error.message || 'Failed to send notification',
      })
    }
  }

  return results
}

/**
 * Send email notification
 */
async function sendEmailNotification(
  payload: NotificationPayload,
  preferences: NotificationPreferences
): Promise<NotificationResult> {
  try {
    const messageId = await sendEmail({
      userId: payload.userId,
      subject: payload.title,
      body: formatEmailBody(payload),
      actionUrl: payload.actionUrl,
      actionLabel: payload.actionLabel,
    })

    return {
      success: true,
      channel: 'email',
      messageId,
    }
  } catch (error: any) {
    return {
      success: false,
      channel: 'email',
      error: error.message || 'Failed to send email',
    }
  }
}

/**
 * Send Slack notification
 */
async function sendSlackNotificationToUser(
  payload: NotificationPayload,
  preferences: NotificationPreferences
): Promise<NotificationResult> {
  try {
    const messageId = await sendSlackNotification({
      userId: payload.userId,
      text: payload.title,
      blocks: formatSlackBlocks(payload),
    })

    return {
      success: true,
      channel: 'slack',
      messageId,
    }
  } catch (error: any) {
    return {
      success: false,
      channel: 'slack',
      error: error.message || 'Failed to send Slack notification',
    }
  }
}

/**
 * Send in-app notification
 */
async function sendInAppNotification(
  payload: NotificationPayload
): Promise<NotificationResult> {
  const supabase = await createClient()

  try {
    const { data, error } = await supabase
      .from('notifications')
      .insert({
        user_id: payload.userId,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        priority: payload.priority || 'medium',
        action_url: payload.actionUrl,
        action_label: payload.actionLabel,
        metadata: payload.metadata || {},
        read: false,
        created_at: new Date().toISOString(),
      })
      .select()
      .single()

    if (error) {
      throw error
    }

    return {
      success: true,
      channel: 'in_app',
      messageId: data.id,
    }
  } catch (error: any) {
    return {
      success: false,
      channel: 'in_app',
      error: error.message || 'Failed to create in-app notification',
    }
  }
}

/**
 * Format email body
 */
function formatEmailBody(payload: NotificationPayload): string {
  const priorityEmoji = {
    low: '📌',
    medium: '📧',
    high: '⚠️',
    urgent: '🚨',
  }

  const emoji = priorityEmoji[payload.priority || 'medium']

  return `
${emoji} ${payload.title}

${payload.message}

${payload.actionUrl && payload.actionLabel ? `\n[${payload.actionLabel}](${payload.actionUrl})` : ''}

---
This is an automated notification from ExecuteOS.
`
}

/**
 * Format Slack blocks
 */
function formatSlackBlocks(payload: NotificationPayload): any[] {
  const priorityColor = {
    low: '#36a64f',
    medium: '#439fe0',
    high: '#ff9900',
    urgent: '#ff0000',
  }

  const color = priorityColor[payload.priority || 'medium']

  const blocks: any[] = [
    {
      type: 'header',
      text: {
        type: 'plain_text',
        text: payload.title,
      },
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: payload.message,
      },
    },
  ]

  if (payload.actionUrl && payload.actionLabel) {
    blocks.push({
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: {
            type: 'plain_text',
            text: payload.actionLabel,
          },
          url: payload.actionUrl,
          style: 'primary',
        },
      ],
    })
  }

  return blocks
}

/**
 * Mark notification as read
 */
export async function markNotificationAsRead(
  userId: string,
  notificationId: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('notifications')
    .update({ read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('user_id', userId)
}

/**
 * Get unread notifications for user
 */
export async function getUnreadNotifications(
  userId: string,
  limit: number = 50
): Promise<any[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .eq('read', false)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    throw error
  }

  return data || []
}
