/**
 * PHASE 3: Notifications System
 * 
 * Sends notifications for:
 * - Value created
 * - Input required
 * - Risk/incident
 * 
 * No spam - only meaningful notifications
 */

import { createClient } from '@/lib/supabase/server'

export type NotificationType = 
  | 'value_created'      // Something valuable was accomplished
  | 'input_required'     // User action needed
  | 'risk_incident'      // Risk detected or incident occurred
  | 'milestone_reached'   // KPI milestone achieved
  | 'execution_complete' // Execution finished
  | 'execution_failed'   // Execution failed

export interface Notification {
  id?: string
  userId: string
  type: NotificationType
  title: string
  message: string
  actionUrl?: string
  actionLabel?: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  read: boolean
  createdAt: string
  data?: Record<string, any>
}

/**
 * Send notification
 */
export async function sendNotification(
  userId: string,
  type: NotificationType,
  title: string,
  message: string,
  options?: {
    actionUrl?: string
    actionLabel?: string
    priority?: 'low' | 'medium' | 'high' | 'urgent'
    data?: Record<string, any>
  }
): Promise<string> {
  const supabase = await createClient()
  
  // Check user notification preferences
  const preferences = await getUserNotificationPreferences(userId)
  
  // Skip if user has disabled this notification type
  if (preferences.disabledTypes.includes(type)) {
    return '' // Notification skipped
  }
  
  // Determine priority if not provided
  const priority = options?.priority || getDefaultPriority(type)
  
  // Skip low-priority if user prefers only important
  if (priority === 'low' && preferences.onlyImportant) {
    return '' // Notification skipped
  }
  
  const notification: Notification = {
    userId,
    type,
    title,
    message,
    actionUrl: options?.actionUrl,
    actionLabel: options?.actionLabel,
    priority,
    read: false,
    createdAt: new Date().toISOString(),
    data: options?.data,
  }
  
  const { data, error } = await supabase
    .from('notifications')
    .insert({
      user_id: userId,
      type,
      title,
      message,
      action_url: options?.actionUrl,
      action_label: options?.actionLabel,
      priority,
      read: false,
      data: options?.data || {},
    })
    .select('id')
    .single()
  
  if (error) {
    throw new Error(`Failed to send notification: ${error.message}`)
  }
  
  // Send via channels (email, Slack, push) if configured
  await sendNotificationChannels(userId, notification, preferences)
  
  return data.id
}

/**
 * Get default priority for notification type
 */
function getDefaultPriority(type: NotificationType): 'low' | 'medium' | 'high' | 'urgent' {
  switch (type) {
    case 'value_created':
      return 'medium'
    case 'input_required':
      return 'high'
    case 'risk_incident':
      return 'urgent'
    case 'milestone_reached':
      return 'medium'
    case 'execution_complete':
      return 'low'
    case 'execution_failed':
      return 'high'
    default:
      return 'medium'
  }
}

/**
 * Get user notification preferences
 */
async function getUserNotificationPreferences(userId: string): Promise<{
  disabledTypes: NotificationType[]
  onlyImportant: boolean
  channels: string[]
}> {
  const supabase = await createClient()
  
  const { data: prefs } = await supabase
    .from('user_preferences')
    .select('notification_preferences')
    .eq('user_id', userId)
    .single()
  
  if (!prefs) {
    return {
      disabledTypes: [],
      onlyImportant: false,
      channels: ['in_app'],
    }
  }
  
  const notificationPrefs = (prefs as any).notification_preferences || {}
  
  return {
    disabledTypes: notificationPrefs.disabledTypes || [],
    onlyImportant: notificationPrefs.onlyImportant || false,
    channels: notificationPrefs.channels || ['in_app'],
  }
}

/**
 * Send notification via configured channels
 */
async function sendNotificationChannels(
  userId: string,
  notification: Notification,
  preferences: { channels: string[] }
): Promise<void> {
  // Send via configured channels
  for (const channel of preferences.channels) {
    try {
      switch (channel) {
        case 'email':
          await sendEmailNotification(userId, notification)
          break
        case 'slack':
          await sendSlackNotification(userId, notification)
          break
        case 'push':
          // Push notifications would be handled by mobile app
          break
        case 'in_app':
          // Already stored in database
          break
      }
    } catch (error) {
      console.warn(`Failed to send notification via ${channel}:`, error)
    }
  }
}

/**
 * Send email notification
 */
async function sendEmailNotification(userId: string, notification: Notification): Promise<void> {
  // This would integrate with email service (SendGrid, Resend, etc.)
  // For now, just log
  console.log(`Email notification to ${userId}: ${notification.title}`)
}

/**
 * Send Slack notification
 */
async function sendSlackNotification(userId: string, notification: Notification): Promise<void> {
  // This would integrate with Slack API
  // For now, just log
  console.log(`Slack notification to ${userId}: ${notification.title}`)
}

/**
 * Mark notification as read
 */
export async function markNotificationRead(notificationId: string, userId: string): Promise<void> {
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
export async function getUnreadNotifications(userId: string): Promise<Notification[]> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .eq('read', false)
    .order('created_at', { ascending: false })
    .limit(50)
  
  if (error) {
    throw new Error(`Failed to get notifications: ${error.message}`)
  }
  
  return (data || []).map(n => ({
    id: n.id,
    userId: n.user_id,
    type: n.type as NotificationType,
    title: n.title,
    message: n.message,
    actionUrl: n.action_url,
    actionLabel: n.action_label,
    priority: n.priority,
    read: n.read,
    createdAt: n.created_at,
    data: n.data,
  }))
}
