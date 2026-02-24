/**
 * Copy Polish
 * 
 * PHASE 8: Remove ChatGPT-feel, enforce ownership language
 */

/**
 * Transform ChatGPT-like responses to ownership language
 */
export function polishResponse(content: string): string {
  let polished = content

  // Remove "I can help" / "Would you like me to"
  polished = polished.replace(/\b(I can help|Would you like me to|I'd be happy to|I can assist)\b/gi, 'I\'m')
  polished = polished.replace(/\b(Here's a draft|Here's what I|Let me)\b/gi, 'I\'ve')
  
  // Replace passive with active
  polished = polished.replace(/\b(Here's|Here is|This is)\b/gi, 'I\'ve created')
  polished = polished.replace(/\b(I've created a draft|I've prepared a draft)\b/gi, 'I\'ve created')
  
  // Remove question-first patterns
  polished = polished.replace(/^(Would you like|Do you want|Should I|Can I help you)\b/gi, '')
  
  // Replace "help" with "handle"
  polished = polished.replace(/\b(help you|help with|assist with)\b/gi, 'handle')
  
  // Replace "draft" with ownership language
  polished = polished.replace(/\b(draft|prepared|created a draft)\b/gi, (match, offset, string) => {
    // Only replace if it's about creating something
    if (string.substring(Math.max(0, offset - 20), offset).match(/\b(created|prepared|made)\b/i)) {
      return 'created'
    }
    return match
  })
  
  // Remove filler phrases
  polished = polished.replace(/\b(actually|basically|essentially|generally|typically)\b/gi, '')
  
  // Ensure ownership statements
  if (!polished.match(/\b(I'm|I've|I'll|I will|Handling|Handled)\b/i)) {
    // Add ownership prefix if missing
    polished = `I'm handling this. ${polished}`
  }

  return polished.trim()
}

/**
 * Transform error messages to calm, ownership language
 */
export function polishError(message: string): string {
  let polished = message

  // Remove "error" language
  polished = polished.replace(/\b(error|failed|failure|broken)\b/gi, (match) => {
    if (match.toLowerCase() === 'error') return 'paused'
    if (match.toLowerCase() === 'failed') return 'couldn\'t complete'
    if (match.toLowerCase() === 'failure') return 'issue'
    if (match.toLowerCase() === 'broken') return 'not working'
    return match
  })

  // Add ownership
  if (!polished.match(/\b(I|I'm|I've)\b/i)) {
    polished = `I paused because ${polished.toLowerCase()}`
  }

  return polished
}

/**
 * Transform system messages to ownership language
 */
export function polishSystemMessage(message: string): string {
  let polished = message

  // Replace system language with ownership
  polished = polished.replace(/\b(System|The system|ExecuteOS)\b/gi, 'I')
  polished = polished.replace(/\b(processing|executing|running)\b/gi, 'handling')
  polished = polished.replace(/\b(completed|finished|done)\b/gi, 'completed')
  polished = polished.replace(/\b(stopped|paused|blocked)\b/gi, (match) => {
    if (match.toLowerCase() === 'stopped') return 'paused'
    if (match.toLowerCase() === 'blocked') return 'needs your input'
    return match
  })

  return polished
}

/**
 * Check if content needs polishing
 */
export function needsPolishing(content: string): boolean {
  const chatgptPatterns = [
    /\b(I can help|Would you like|Here's a draft|Let me help)\b/i,
    /\b(Here's|Here is)\b.*\b(draft|prepared)\b/i,
    /^(Would you like|Do you want|Should I)\b/i,
    /\b(error|failed|failure)\b/i,
  ]

  return chatgptPatterns.some(pattern => pattern.test(content))
}
