// Deterministic dedupe key generation for idempotency
// These keys ensure that duplicate actions are not created even if orchestrator runs multiple times

import crypto from 'crypto'

/**
 * Generate a deterministic dedupe key for an action
 * Format: hash(user_id + action_type + resource_identifier + day_bucket)
 */
export function generateDedupeKey(params: {
  userId: string
  actionType: string
  resourceId?: string
  resourceType?: string
  intent?: string // Normalized intent/content for reply-based actions
  dayBucket?: string // YYYY-MM-DD format for day-based deduplication
}): string {
  const { userId, actionType, resourceId, resourceType, intent, dayBucket } = params

  // Normalize intent (strip whitespace, lowercase, remove extra spaces)
  const normalizedIntent = intent
    ? intent
        .toLowerCase()
        .trim()
        .replace(/\s+/g, ' ')
        .substring(0, 100) // Limit length for consistent hashing
    : ''

  // Use today's date if dayBucket not provided (default to day-level deduplication)
  const bucket = dayBucket || new Date().toISOString().split('T')[0]

  // Build key components
  const components = [
    userId,
    actionType,
    resourceType || '',
    resourceId || '',
    normalizedIntent,
    bucket,
  ]

  const keyString = components.join('|')

  // Generate deterministic hash
  return crypto.createHash('sha256').update(keyString).digest('hex').substring(0, 32)
}

/**
 * Generate dedupe key for email reply
 */
export function generateEmailReplyDedupeKey(params: {
  userId: string
  threadId: string
  normalizedReplyIntent: string // First 100 chars of normalized reply content
  dayBucket?: string
}): string {
  return generateDedupeKey({
    userId: params.userId,
    actionType: 'email_reply',
    resourceId: params.threadId,
    resourceType: 'message',
    intent: params.normalizedReplyIntent,
    dayBucket: params.dayBucket,
  })
}

/**
 * Generate dedupe key for calendar response
 */
export function generateCalendarResponseDedupeKey(params: {
  userId: string
  eventId: string
  responseStatus: 'accept' | 'decline' | 'tentative'
}): string {
  return generateDedupeKey({
    userId: params.userId,
    actionType: 'calendar_respond',
    resourceId: params.eventId,
    resourceType: 'calendar_event',
    intent: params.responseStatus,
  })
}

/**
 * Generate dedupe key for Slack send
 */
export function generateSlackSendDedupeKey(params: {
  userId: string
  channelId: string
  normalizedMessage: string
  dayBucket?: string
}): string {
  return generateDedupeKey({
    userId: params.userId,
    actionType: 'slack_send',
    resourceId: params.channelId,
    resourceType: 'slack_channel',
    intent: params.normalizedMessage,
    dayBucket: params.dayBucket,
  })
}

/**
 * Generate dedupe key for task output
 */
export function generateTaskOutputDedupeKey(params: {
  userId: string
  taskSourceId: string
  outputType: string
}): string {
  return generateDedupeKey({
    userId: params.userId,
    actionType: 'task_output',
    resourceId: params.taskSourceId,
    resourceType: 'task',
    intent: params.outputType,
  })
}

/**
 * Normalize content for dedupe key generation
 * Removes extra whitespace, normalizes quotes, etc.
 */
export function normalizeContentForDedupe(content: string): string {
  return content
    .toLowerCase()
    .trim()
    .replace(/[""]/g, '"') // Normalize quotes
    .replace(/['']/g, "'")
    .replace(/\s+/g, ' ') // Normalize whitespace
    .substring(0, 100) // Limit length
}
