/**
 * Intent Receipt Preview: Immediate local preview shown before backend responds.
 * 
 * This provides instant feedback (<300ms) to make ExecutionOS feel responsive
 * even when real-world actions take time.
 */

export interface IntentReceiptPreview {
  /** User's intent text */
  requested: string
  /** Likely domain (from classifier/URL parsing) */
  likelyDomain: string | null
  /** Preview steps (2-3 bullets from template/goalType defaults) */
  previewSteps: string[]
  /** How we'll confirm completion */
  expectedVerification: string
  /** Whether login may be required */
  requiresLogin?: boolean
  /** Whether approval will be required */
  requiresApproval?: boolean
  /** Whether this is a high-risk domain */
  highRiskDomain?: boolean
  /** Goal type classification */
  goalType?: string
  /** Time expectation category */
  timeExpectation?: 'quick' | 'moment' | 'minute'
}

/**
 * Generate a local preview immediately from intent text.
 * This is a best-guess preview that will be updated when backend responds.
 */
export function generateLocalPreview(intent: string, url?: string | null): IntentReceiptPreview {
  const lowerIntent = intent.toLowerCase()
  
  // Domain detection from URL or intent
  let likelyDomain: string | null = null
  if (url) {
    try {
      const urlObj = new URL(url)
      likelyDomain = urlObj.hostname.replace('www.', '')
    } catch {
      // Invalid URL, try to extract from intent
      const urlMatch = intent.match(/(?:https?:\/\/)?(?:www\.)?([a-zA-Z0-9-]+\.[a-zA-Z]{2,})/i)
      if (urlMatch) {
        likelyDomain = urlMatch[1]
      }
    }
  } else {
    // Try to extract domain from intent text
    const urlMatch = intent.match(/(?:https?:\/\/)?(?:www\.)?([a-zA-Z0-9-]+\.[a-zA-Z]{2,})/i)
    if (urlMatch) {
      likelyDomain = urlMatch[1]
    }
  }
  
  // Goal type classification (simple heuristics)
  let goalType: string = 'general'
  let previewSteps: string[] = []
  let expectedVerification = 'I\'ll confirm when complete.'
  let requiresLogin = false
  let requiresApproval = false
  let highRiskDomain = false
  
  // Email-related
  if (lowerIntent.includes('email') || lowerIntent.includes('send') || lowerIntent.includes('message')) {
    goalType = 'email'
    previewSteps = [
      'Compose your message',
      'Review and send',
    ]
    expectedVerification = 'Email sent confirmation'
    requiresLogin = true
  }
  // Calendar-related
  else if (lowerIntent.includes('calendar') || lowerIntent.includes('meeting') || lowerIntent.includes('schedule')) {
    goalType = 'calendar'
    previewSteps = [
      'Check your calendar',
      'Create or update event',
    ]
    expectedVerification = 'Calendar event confirmation'
    requiresLogin = true
  }
  // Web search/browse
  else if (lowerIntent.includes('search') || lowerIntent.includes('find') || lowerIntent.includes('look up')) {
    goalType = 'search'
    previewSteps = [
      'Search for information',
      'Compile results',
    ]
    expectedVerification = 'Results summary provided'
  }
  // Form/data entry
  else if (lowerIntent.includes('fill') || lowerIntent.includes('form') || lowerIntent.includes('submit')) {
    goalType = 'form'
    previewSteps = [
      'Fill out the form',
      'Review and submit',
    ]
    expectedVerification = 'Form submission confirmation'
    requiresApproval = true
  }
  // Default
  else {
    previewSteps = [
      'Understanding your request',
      'Taking action',
      'Confirming completion',
    ]
  }
  
  // High-risk domains (payment, banking, etc.)
  const highRiskKeywords = ['pay', 'bank', 'credit', 'card', 'purchase', 'buy', 'checkout']
  if (highRiskKeywords.some(kw => lowerIntent.includes(kw))) {
    highRiskDomain = true
    requiresApproval = true
  }
  
  // Time expectation (rough estimate)
  let timeExpectation: 'quick' | 'moment' | 'minute' = 'moment'
  if (lowerIntent.includes('quick') || lowerIntent.includes('fast') || lowerIntent.includes('simple')) {
    timeExpectation = 'quick'
  } else if (lowerIntent.includes('complex') || lowerIntent.includes('multiple') || lowerIntent.includes('several')) {
    timeExpectation = 'minute'
  }
  
  return {
    requested: intent,
    likelyDomain,
    previewSteps,
    expectedVerification,
    requiresLogin,
    requiresApproval,
    highRiskDomain,
    goalType,
    timeExpectation,
  }
}
