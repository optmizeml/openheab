/**
 * PART 1: Product Language Mapping
 * 
 * Replace technical automation language with consumer-friendly terms
 * ExecutionOS = "An automatic money protection system"
 */

export const PRODUCT_LANGUAGE = {
  // Core identity
  productName: 'ExecutionOS',
  productTagline: 'An automatic money protection system',
  
  // Banned words (never use in UI)
  banned: [
    'automation',
    'workflow',
    'agent',
    'AI',
    'tool',
    'task',
    'DAG',
    'run',
    'monitor',
  ],
  
  // Language replacements
  replacements: {
    // Responsibility → Guard
    'responsibility': 'guard',
    'responsibilities': 'guards',
    'Responsibility': 'Guard',
    'Responsibilities': 'Guards',
    
    // Monitor → Watch
    'monitor': 'watch',
    'monitors': 'watches',
    'Monitor': 'Watch',
    'Monitors': 'Watches',
    'monitoring': 'watching',
    'Monitoring': 'Watching',
    
    // Run → Attempt
    'run': 'attempt',
    'runs': 'attempts',
    'Run': 'Attempt',
    'Runs': 'Attempts',
    'running': 'checking',
    'Running': 'Checking',
    
    // Verified → Confirmed
    'verified': 'confirmed',
    'verify': 'confirm',
    'verification': 'confirmation',
    'Verified': 'Confirmed',
    'Verify': 'Confirm',
    'Verification': 'Confirmation',
    
    // Blocked → Needs you
    'blocked': 'needs you',
    'Blocked': 'Needs you',
    
    // Execution → Handling
    'execution': 'handling',
    'execute': 'handle',
    'executing': 'handling',
    'Execution': 'Handling',
    'Execute': 'Handle',
    'Executing': 'Handling',
    
    // Organization → Workspace
    'organization': 'workspace',
    'organizations': 'workspaces',
    'Organization': 'Workspace',
    'Organizations': 'Workspaces',
    
    // Member → Operator
    'member': 'operator',
    'members': 'operators',
    'Member': 'Operator',
    'Members': 'Operators',
    
    // Other replacements
    'automation': 'protection',
    'workflow': 'protection',
    'agent': 'system',
    'AI': '',
    'tool': 'protection',
    'task': 'action',
    'DAG': '',
  },
  
  // Outcome-focused language
  outcomes: {
    'Stop charges': 'Stop charges',
    'Get refunds': 'Get refunds',
    'Collect invoices': 'Collect invoices',
    'Watch billing': 'Watch billing',
    'Cancel subscriptions': 'Cancel subscriptions',
  },
  
  // Protection-focused language
  protection: {
    'Protected right now': 'Protected right now',
    'Recently handled': 'Recently handled',
    'Potential issues': 'Potential issues',
    'Value saved': 'Value saved',
  },
  
  // Trust indicators
  trust: {
    'Connection health': 'Connection health',
    'Last checked': 'Last checked',
    'Confirmation method': 'Confirmation method',
    'Proof available': 'Proof available',
  },
  
  // Payment framing
  payment: {
    'Keep protection active': 'Keep protection active',
    'We\'ll stop watching some accounts soon': 'We\'ll stop watching some accounts soon',
  },
}

/**
 * Replace technical language with product language
 */
export function translate(text: string): string {
  let translated = text
  
  // Apply replacements
  for (const [technical, consumer] of Object.entries(PRODUCT_LANGUAGE.replacements)) {
    if (consumer) {
      // Case-insensitive replacement with word boundaries
      const regex = new RegExp(`\\b${technical}\\b`, 'gi')
      translated = translated.replace(regex, consumer)
    } else {
      // Remove banned words
      const regex = new RegExp(`\\b${technical}\\b`, 'gi')
      translated = translated.replace(regex, '')
    }
  }
  
  // Clean up extra spaces
  translated = translated.replace(/\s+/g, ' ').trim()
  
  return translated
}

/**
 * Check if text contains banned words
 */
export function containsBannedWords(text: string): boolean {
  const lower = text.toLowerCase()
  return PRODUCT_LANGUAGE.banned.some(word => lower.includes(word))
}

/**
 * Humanize proof story language
 */
export function humanizeProofStory(story: {
  headline: string
  summary: string
  impactValue?: string
}): {
  headline: string
  summary: string
  impactValue?: string
} {
  // Rewrite headlines for human meaning
  const headlineMap: Record<string, string> = {
    'Cancelled a subscription automatically': 'We stopped a recurring charge before the next billing cycle',
    'Sent an email automatically': 'We delivered your message',
    'Scheduled a calendar event automatically': 'We added the event to your calendar',
    'Applied to a job automatically': 'We submitted your application',
    'Acquired a new client automatically': 'We connected with a new lead',
    'Posted to social media automatically': 'We published your content',
    'Found information automatically': 'We retrieved the information you needed',
  }
  
  const humanHeadline = headlineMap[story.headline] || story.headline
  
  // Rewrite summary for human meaning
  let humanSummary = story.summary
    .replace(/Handled/g, 'Protected')
    .replace(/automatically/g, '')
    .replace(/Verified with/g, 'Confirmed with')
    .replace(/proof point/g, 'confirmation')
    .replace(/The outcome has been confirmed/g, 'The protection is confirmed')
  
  return {
    headline: humanHeadline,
    summary: humanSummary,
    impactValue: story.impactValue,
  }
}
