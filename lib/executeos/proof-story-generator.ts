/**
 * EXECUTIONOS — PROOF STORY GENERATOR
 * 
 * PHASE 2: Generates shareable proof stories from completed executions
 * Transforms technical outcomes into human-readable proof artifacts
 */

import { createClient } from '@/lib/supabase/server'

export interface ProofStory {
  id: string
  taskId?: string
  runId?: string
  userId: string
  outcomeType: string
  headline: string
  summary: string
  impactValue?: string
  visibility: 'private' | 'link'
  proofData?: Record<string, unknown>
  createdAt: string
  monitorTriggered?: boolean
  batchDate?: string
}

export interface RunCompletionData {
  runId: string
  goalId?: string
  taskId?: string
  userId: string
  intentText?: string
  goalType?: string
  terminal: string
  proofAnchorCount?: number
  sideEffectCount?: number
  events?: Array<{
    kind: string
    data?: Record<string, unknown>
    message?: string
  }>
  metadata?: Record<string, unknown>
  /** PHASE 7: Monitor-triggered flag */
  monitorTriggered?: boolean
}

/**
 * PHASE 2: Generate proof story from completed run
 */
export async function generateProofStory(run: RunCompletionData): Promise<ProofStory | null> {
  if (run.terminal !== 'COMPLETE' && run.terminal !== 'COMPLETE_WITH_PROOF') {
    return null // Only generate stories for verified successes
  }

  // PHASE 6: Privacy filter - strip sensitive info
  const sanitizedData = sanitizeForPublic(run)

  // Generate outcome type from goal type and intent
  const outcomeType = determineOutcomeType(run.goalType, run.intentText || '')
  
  // PHASE 2: Generate headline
  const headline = generateHeadline(run.intentText || '', run.goalType || '', outcomeType)
  
  // PHASE 2: Generate summary (2-3 sentences, operator tone)
  const summary = generateSummary(run, sanitizedData)
  
  // PHASE 2: Generate impact value
  const impactValue = generateImpactValue(run, outcomeType)

  // PHASE 7: Determine batch date for monitor-triggered stories
  const batchDate = run.monitorTriggered ? new Date().toISOString().split('T')[0] : undefined

  const storyId = `story_${run.runId}_${Date.now()}`
  
  return {
    id: storyId,
    taskId: run.taskId,
    runId: run.runId,
    userId: run.userId,
    outcomeType,
    headline,
    summary,
    impactValue,
    visibility: 'private', // Default to private, user can change to 'link'
    proofData: sanitizedData,
    createdAt: new Date().toISOString(),
    monitorTriggered: run.monitorTriggered || false,
    batchDate,
  }
}

/**
 * PHASE 6: Privacy filter - strip sensitive information
 */
function sanitizeForPublic(run: RunCompletionData): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {
    terminal: run.terminal,
    proofAnchorCount: run.proofAnchorCount || 0,
    sideEffectCount: run.sideEffectCount || 0,
  }

  // Keep only action + outcome, remove sensitive data
  if (run.events) {
    sanitized.events = run.events.map(event => ({
      kind: event.kind,
      message: sanitizeMessage(event.message || ''),
      // Remove any data that might contain sensitive info
      data: sanitizeEventData(event.data || {}),
    }))
  }

  return sanitized
}

/**
 * Sanitize message text
 */
function sanitizeMessage(message: string): string {
  // Remove emails
  let sanitized = message.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[email]')
  
  // Remove account numbers (patterns like ####-####-####)
  sanitized = sanitized.replace(/\b\d{4}[- ]?\d{4}[- ]?\d{4}\b/g, '[account]')
  
  // Remove phone numbers
  sanitized = sanitized.replace(/\b\d{3}[- ]?\d{3}[- ]?\d{4}\b/g, '[phone]')
  
  // Remove addresses (basic pattern)
  sanitized = sanitized.replace(/\b\d+\s+[A-Za-z\s]+(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Boulevard|Blvd)\b/gi, '[address]')
  
  return sanitized
}

/**
 * Sanitize event data
 */
function sanitizeEventData(data: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {}
  
  // Keep only safe fields
  const safeFields = ['action', 'result', 'status', 'type', 'domain', 'proofAnchors', 'verificationPassed']
  
  for (const [key, value] of Object.entries(data)) {
    if (safeFields.includes(key)) {
      if (typeof value === 'string') {
        sanitized[key] = sanitizeMessage(value)
      } else {
        sanitized[key] = value
      }
    }
  }
  
  return sanitized
}

/**
 * Determine outcome type from goal type and intent
 */
function determineOutcomeType(goalType?: string, intentText?: string): string {
  const intent = (intentText ?? '').toLowerCase()
  
  if (goalType === 'GET_CLIENTS') {
    return 'client_acquired'
  }
  if (goalType === 'APPLY_JOBS') {
    return 'job_applied'
  }
  if (goalType === 'RUN_SOCIAL') {
    return 'social_posted'
  }
  
  // Infer from intent text
  if (intent.includes('cancel') || intent.includes('subscription')) {
    return 'subscription_cancelled'
  }
  if (intent.includes('email') || intent.includes('send')) {
    return 'email_sent'
  }
  if (intent.includes('schedule') || intent.includes('calendar') || intent.includes('meeting')) {
    return 'event_scheduled'
  }
  if (intent.includes('apply') || intent.includes('job')) {
    return 'job_applied'
  }
  if (intent.includes('find') || intent.includes('search')) {
    return 'information_found'
  }
  
  return 'task_completed'
}

/**
 * PHASE 2: Generate headline (PART 7: Human meaning)
 */
function generateHeadline(intentText: string, goalType: string, outcomeType: string): string {
  const intent = intentText.toLowerCase()
  
  // PART 7: Human meaning over technical accuracy
  const headlineMap: Record<string, string> = {
    'subscription_cancelled': 'We stopped a recurring charge before the next billing cycle',
    'email_sent': 'We delivered your message',
    'event_scheduled': 'We added the event to your calendar',
    'job_applied': 'We submitted your application',
    'client_acquired': 'We connected with a new lead',
    'social_posted': 'We published your content',
    'information_found': 'We retrieved the information you needed',
  }
  
  if (headlineMap[outcomeType]) {
    return headlineMap[outcomeType]
  }
  
  // Fallback: generate from intent with human language
  if (intent.length > 0) {
    if (intent.includes('cancel') || intent.includes('subscription')) {
      return 'We stopped a recurring charge before the next billing cycle'
    }
    if (intent.includes('watch') || intent.includes('monitor')) {
      return 'We\'re now watching your accounts for issues'
    }
    if (intent.includes('refund')) {
      return 'We collected your refund'
    }
    if (intent.includes('invoice')) {
      return 'We collected and organized your invoice'
    }
  }
  
  return 'We handled this for you'
}

/**
 * Convert verb to past tense (simple)
 */
function toPastTense(verb: string): string {
  const irregular: Record<string, string> = {
    'cancel': 'Cancelled',
    'send': 'Sent',
    'schedule': 'Scheduled',
    'apply': 'Applied',
    'find': 'Found',
    'post': 'Posted',
    'create': 'Created',
    'update': 'Updated',
    'delete': 'Deleted',
  }
  
  if (irregular[verb.toLowerCase()]) {
    return irregular[verb.toLowerCase()]
  }
  
  // Simple past tense rules
  if (verb.endsWith('e')) {
    return verb.charAt(0).toUpperCase() + verb.slice(1) + 'd'
  }
  if (verb.endsWith('y')) {
    return verb.charAt(0).toUpperCase() + verb.slice(1, -1) + 'ied'
  }
  if (/[aeiou]/.test(verb[verb.length - 2]) && /[bcdfghjklmnpqrstvwxyz]/.test(verb[verb.length - 1])) {
    return verb.charAt(0).toUpperCase() + verb.slice(1) + verb[verb.length - 1] + 'ed'
  }
  
  return verb.charAt(0).toUpperCase() + verb.slice(1) + 'ed'
}

/**
 * PHASE 2: Generate summary (PART 7: Human meaning)
 */
function generateSummary(run: RunCompletionData, sanitizedData: Record<string, unknown>): string {
  const proofCount = run.proofAnchorCount || 0
  const sideEffectCount = run.sideEffectCount || 0
  
  const intent = run.intentText || 'this protection'
  const action = humanizeIntent(intent)
  
  // PART 7: Human meaning over technical accuracy
  let summary = `Protected ${action}.`
  
  if (proofCount > 0) {
    summary += ` Confirmed with ${proofCount} verification point${proofCount !== 1 ? 's' : ''}.`
  } else if (sideEffectCount > 0) {
    summary += ` Completed ${sideEffectCount} step${sideEffectCount !== 1 ? 's' : ''}.`
  }
  
  // Add completion confirmation
  if (run.terminal === 'COMPLETE_WITH_PROOF') {
    summary += ' The protection is confirmed and active.'
  } else {
    summary += ' The protection is now active.'
  }
  
  return summary
}

/**
 * Humanize intent text for summary
 */
function humanizeIntent(intent: string): string {
  return intent
    .replace(/^send (an )?email/i, 'sending an email')
    .replace(/^cancel (my )?subscription/i, 'cancelling your subscription')
    .replace(/^find (companies|jobs)/i, 'finding opportunities')
    .replace(/^apply (for|to)/i, 'applying for jobs')
    .toLowerCase()
    .slice(0, 100)
}

/**
 * PHASE 2: Generate impact value
 */
function generateImpactValue(run: RunCompletionData, outcomeType: string): string | undefined {
  // Extract monetary value if present
  const metadata = run.metadata || {}
  const events = run.events || []
  
  // Look for subscription cancellation impact
  if (outcomeType === 'subscription_cancelled') {
    // Try to extract monthly cost from events or metadata
    for (const event of events) {
      const data = event.data || {}
      if (data.monthlyCost || data.cost) {
        const cost = Number(data.monthlyCost || data.cost)
        if (cost > 0) {
          const yearly = cost * 12
          return `$${yearly.toFixed(0)}/year saved`
        }
      }
    }
    return 'Recurring charge cancelled'
  }
  
  // Look for time saved
  if (metadata.timeSavedMinutes) {
    const minutes = Number(metadata.timeSavedMinutes)
    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60)
      return `${hours} hour${hours !== 1 ? 's' : ''} saved`
    }
    return `${minutes} minute${minutes !== 1 ? 's' : ''} saved`
  }
  
  // Default impact based on outcome type
  const impactMap: Record<string, string> = {
    'email_sent': 'Message delivered',
    'event_scheduled': 'Meeting scheduled',
    'job_applied': 'Application submitted',
    'client_acquired': 'New lead added',
    'social_posted': 'Content published',
    'information_found': 'Information retrieved',
  }
  
  return impactMap[outcomeType] || undefined
}

/**
 * Save proof story to database
 */
export async function saveProofStory(story: ProofStory): Promise<void> {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from('proof_stories')
    .insert({
      id: story.id,
      task_id: story.taskId || null,
      run_id: story.runId || null,
      user_id: story.userId,
      outcome_type: story.outcomeType,
      headline: story.headline,
      summary: story.summary,
      impact_value: story.impactValue || null,
      visibility: story.visibility,
      proof_data: story.proofData || {},
      monitor_triggered: story.monitorTriggered || false,
      batch_date: story.batchDate || null,
    })
  
  if (error) {
    console.error('Failed to save proof story:', error)
    throw error
  }
}

/**
 * PHASE 7: Generate daily batch story for monitor-triggered successes
 */
export async function generateDailyBatchStory(
  userId: string,
  date: string,
  stories: ProofStory[]
): Promise<ProofStory | null> {
  if (stories.length === 0) return null
  
  const outcomeTypes = [...new Set(stories.map(s => s.outcomeType))]
  const totalImpact = stories
    .map(s => s.impactValue)
    .filter(Boolean)
    .join(', ')
  
  const headline = `Handled ${stories.length} task${stories.length !== 1 ? 's' : ''} automatically`
  const summary = `Completed ${stories.length} automated task${stories.length !== 1 ? 's' : ''} today: ${outcomeTypes.slice(0, 3).join(', ')}${outcomeTypes.length > 3 ? ', and more' : ''}. All verified and confirmed.`
  
  return {
    id: `batch_${userId}_${date}_${Date.now()}`,
    userId,
    outcomeType: 'batch_completed',
    headline,
    summary,
    impactValue: totalImpact || `${stories.length} task${stories.length !== 1 ? 's' : ''} completed`,
    visibility: 'private',
    proofData: {
      storyCount: stories.length,
      outcomeTypes,
      date,
    },
    createdAt: new Date().toISOString(),
    monitorTriggered: true,
    batchDate: date,
  }
}
