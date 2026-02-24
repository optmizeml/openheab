/**
 * Email Deliverability Safeguards
 * Phase 2: Production-grade email safety
 */

// Common spam trigger words (non-exhaustive, should be expanded)
const SPAM_TRIGGER_WORDS = [
  'free', 'guarantee', 'act now', 'limited time', 'click here', 'buy now',
  'urgent', 'congratulations', 'winner', 'prize', 'cash', 'money back',
  'no risk', 'special promotion', 'exclusive offer', 'one time', 'deal',
  'discount', 'save', 'lowest price', 'cheap', 'affordable', 'bargain',
  'miracle', 'amazing', 'incredible', 'revolutionary', 'breakthrough',
  'secret', 'hidden', 'insider', 'confidential', 'guaranteed income',
  'work from home', 'make money', 'get rich', 'earn $', 'income opportunity',
]

// High-risk spam patterns
const SPAM_PATTERNS = [
  /[A-Z]{3,}/g, // Excessive caps
  /!{2,}/g, // Multiple exclamation marks
  /\$[0-9]+/g, // Dollar amounts
  /(click|here|now|today|urgent)/gi, // Urgency words
]

export interface SpamCheckResult {
  isSpam: boolean
  score: number // 0-100, higher = more spammy
  triggers: string[]
  suggestions: string[]
}

/**
 * Check email for spam triggers
 */
export function checkSpamWords(subject: string, body: string): SpamCheckResult {
  const text = `${subject} ${body}`.toLowerCase()
  const triggers: string[] = []
  let score = 0

  // Check for spam trigger words
  for (const word of SPAM_TRIGGER_WORDS) {
    if (text.includes(word.toLowerCase())) {
      triggers.push(`Contains spam word: "${word}"`)
      score += 2
    }
  }

  // Check for spam patterns
  for (const pattern of SPAM_PATTERNS) {
    const matches = text.match(pattern)
    if (matches && matches.length > 0) {
      triggers.push(`Matches spam pattern: ${pattern.source}`)
      score += 3
    }
  }

  // Check for excessive caps in subject
  const capsRatio = (subject.match(/[A-Z]/g) || []).length / subject.length
  if (capsRatio > 0.3 && subject.length > 10) {
    triggers.push('Excessive capitalization in subject')
    score += 5
  }

  // Check for multiple exclamation marks
  const exclamationCount = (subject.match(/!/g) || []).length
  if (exclamationCount > 1) {
    triggers.push('Multiple exclamation marks in subject')
    score += 3
  }

  // Generate suggestions
  const suggestions: string[] = []
  if (score > 10) {
    suggestions.push('Consider removing urgency words')
    suggestions.push('Reduce capitalization')
    suggestions.push('Use a more professional tone')
  }
  if (triggers.some(t => t.includes('spam word'))) {
    suggestions.push('Replace spam trigger words with professional alternatives')
  }

  return {
    isSpam: score > 15, // Threshold for blocking
    score: Math.min(100, score),
    triggers,
    suggestions,
  }
}

/**
 * Get warm-up pacing based on account age and send history
 * New accounts should start slow to build reputation
 */
export interface WarmupPacing {
  maxEmailsToday: number
  maxEmailsThisWeek: number
  recommendedDelay: number // milliseconds between sends
}

export async function getWarmupPacing(
  userId: string,
  accountCreatedAt: Date,
  totalEmailsSent: number
): Promise<WarmupPacing> {
  const accountAgeDays = Math.floor(
    (Date.now() - accountCreatedAt.getTime()) / (1000 * 60 * 60 * 24)
  )

  // Warm-up schedule:
  // Days 1-7: 5 emails/day
  // Days 8-14: 10 emails/day
  // Days 15-30: 20 emails/day
  // Days 31+: 50 emails/day (normal cap)

  let maxEmailsToday = 5
  let maxEmailsThisWeek = 35
  let recommendedDelay = 120000 // 2 minutes

  if (accountAgeDays >= 31) {
    maxEmailsToday = 50
    maxEmailsThisWeek = 350
    recommendedDelay = 30000 // 30 seconds (normal)
  } else if (accountAgeDays >= 15) {
    maxEmailsToday = 20
    maxEmailsThisWeek = 140
    recommendedDelay = 60000 // 1 minute
  } else if (accountAgeDays >= 8) {
    maxEmailsToday = 10
    maxEmailsThisWeek = 70
    recommendedDelay = 90000 // 1.5 minutes
  }

  // If user has sent many emails successfully, allow faster pacing
  if (totalEmailsSent > 100 && accountAgeDays >= 15) {
    maxEmailsToday = Math.min(50, maxEmailsToday + 10)
    recommendedDelay = Math.max(30000, recommendedDelay - 10000)
  }

  return {
    maxEmailsToday,
    maxEmailsThisWeek,
    recommendedDelay,
  }
}

/**
 * Handle bounce response
 * Updates lead status and emits events
 */
export interface BounceInfo {
  email: string
  bounceType: 'hard' | 'soft' | 'complaint'
  reason?: string
  messageId?: string
}

export async function handleBounce(
  bounceInfo: BounceInfo,
  goalId: string,
  runId: string,
  supabase: any
): Promise<void> {
  const { emitEvent } = await import('./engine')

  // Update lead status
  await supabase
    .from('leads')
    .update({
      status: bounceInfo.bounceType === 'hard' ? 'ignored' : 'new',
    })
    .eq('goal_id', goalId)
    .eq('email', bounceInfo.email)

  // Update sent_email record
  if (bounceInfo.messageId) {
    await supabase
      .from('sent_emails')
      .update({
        bounce_status: bounceInfo.bounceType,
        bounce_reason: bounceInfo.reason,
      })
      .eq('gmail_message_id', bounceInfo.messageId)
  }

  // Emit event
  await emitEvent(runId, goalId, {
    kind: 'warning',
    message: `${bounceInfo.bounceType === 'hard' ? 'Hard' : 'Soft'} bounce: ${bounceInfo.email}`,
    data: {
      email: bounceInfo.email,
      bounceType: bounceInfo.bounceType,
      reason: bounceInfo.reason,
    },
  })

  // For hard bounces, mark as ignored permanently
  if (bounceInfo.bounceType === 'hard') {
    await emitEvent(runId, goalId, {
      kind: 'info',
      message: `Marked ${bounceInfo.email} as ignored due to hard bounce`,
      data: { email: bounceInfo.email },
    })
  }
}

/**
 * Check if email should be sent based on warm-up pacing
 */
export async function shouldSendEmail(
  userId: string,
  accountCreatedAt: Date,
  emailsSentToday: number,
  emailsSentThisWeek: number,
  totalEmailsSent: number
): Promise<{ allowed: boolean; reason?: string; warmupInfo?: WarmupPacing }> {
  const warmupInfo = await getWarmupPacing(userId, accountCreatedAt, totalEmailsSent)

  if (emailsSentToday >= warmupInfo.maxEmailsToday) {
    return {
      allowed: false,
      reason: `Warm-up limit: ${warmupInfo.maxEmailsToday} emails/day (account age: ${Math.floor((Date.now() - accountCreatedAt.getTime()) / (1000 * 60 * 60 * 24))} days)`,
      warmupInfo,
    }
  }

  if (emailsSentThisWeek >= warmupInfo.maxEmailsThisWeek) {
    return {
      allowed: false,
      reason: `Warm-up limit: ${warmupInfo.maxEmailsThisWeek} emails/week`,
      warmupInfo,
    }
  }

  return {
    allowed: true,
    warmupInfo,
  }
}
