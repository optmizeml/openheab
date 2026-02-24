/**
 * Jargon Remover
 * 
 * PHASE 8 — FINAL POLISH
 * 
 * Removes technical jargon from all user-facing text:
 * - API, endpoint, webhook, JSON, OAuth, JWT
 * - Execution mode, capability resolution, router output
 * - Database schema, RLS policy, etc.
 */

/**
 * Remove jargon from text
 */
export function removeJargon(text: string): string {
  let cleaned = text

  // Technical jargon replacements
  const jargonReplacements: Array<[RegExp | string, string]> = [
    // API/Technical terms
    ['API', 'connection'],
    ['endpoint', 'connection'],
    ['webhook', 'notification'],
    ['JSON payload', 'data'],
    ['JSON', 'data'],
    ['OAuth', 'authentication'],
    ['JWT token', 'authentication'],
    ['JWT', 'authentication token'],
    
    // Database terms
    ['database schema', 'data structure'],
    ['RLS policy', 'security rule'],
    ['row-level security', 'security rule'],
    ['migration', 'update'],
    ['query', 'request'],
    
    // System terms
    ['execution mode', 'way to do this'],
    ['capability resolution', 'how to do this'],
    ['router output', 'decision'],
    ['intent classification', 'understanding'],
    ['mode selection', 'choosing how to help'],
    ['domain classification', 'category'],
    
    // Action terms
    ['execute action', 'do this'],
    ['perform action', 'do this'],
    ['trigger action', 'start this'],
    ['capability', 'ability'],
    ['capability class', 'method'],
    
    // Proof terms (keep but simplify)
    ['proof bundle', 'receipt'],
    ['execution receipt', 'receipt'],
    ['verification proof', 'proof'],
    
    // Status terms
    ['status: pending', 'waiting'],
    ['status: completed', 'done'],
    ['status: failed', 'couldn\'t complete'],
    ['status: paused', 'paused'],
    
    // Error terms
    ['error occurred', 'something went wrong'],
    ['exception thrown', 'something went wrong'],
    ['failed to execute', 'couldn\'t do'],
    ['execution failed', 'couldn\'t complete'],
  ]

  for (const [pattern, replacement] of jargonReplacements) {
    if (typeof pattern === 'string') {
      // Case-insensitive string replacement
      const regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
      cleaned = cleaned.replace(regex, replacement)
    } else {
      cleaned = cleaned.replace(pattern, replacement)
    }
  }

  return cleaned
}

/**
 * Check if text contains jargon
 */
export function hasJargon(text: string): boolean {
  const jargonTerms = [
    'API', 'endpoint', 'webhook', 'JSON', 'OAuth', 'JWT', 'schema',
    'RLS', 'capability', 'execution mode', 'router output', 'intent classification',
    'database schema', 'row-level security', 'migration', 'query',
  ]

  const lowerText = text.toLowerCase()
  return jargonTerms.some(term => lowerText.includes(term.toLowerCase()))
}

/**
 * Remove jargon from array of strings
 */
export function removeJargonFromArray(texts: string[]): string[] {
  return texts.map(text => removeJargon(text))
}

/**
 * Clean clarification questions
 */
export function cleanClarificationQuestion(question: string): string {
  let cleaned = removeJargon(question)

  // Make it more conversational
  cleaned = cleaned.replace(/Could you/gi, 'Can you')
  cleaned = cleaned.replace(/Would you/gi, 'Can you')
  cleaned = cleaned.replace(/Please/gi, '')
  cleaned = cleaned.replace(/I need/gi, 'I\'d like')
  cleaned = cleaned.replace(/I require/gi, 'I need')

  return cleaned.trim()
}

/**
 * Clean error messages
 */
export function cleanErrorMessage(message: string): string {
  let cleaned = removeJargon(message)

  // Make errors more human-friendly
  cleaned = cleaned.replace(/Error:/gi, '')
  cleaned = cleaned.replace(/Exception:/gi, '')
  cleaned = cleaned.replace(/Failed:/gi, '')
  cleaned = cleaned.replace(/Unable to/gi, 'I couldn\'t')
  cleaned = cleaned.replace(/Cannot/gi, 'I can\'t')
  cleaned = cleaned.replace(/Failed to/gi, 'Couldn\'t')

  return cleaned.trim()
}
