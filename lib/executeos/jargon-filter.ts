/**
 * Jargon Filter - Applied to all user-facing messages
 * 
 * Automatically removes technical jargon from any user-facing text
 */

import { removeJargon, hasJargon } from './jargon-remover'

/**
 * Apply jargon removal to any user-facing message
 */
export function filterJargon(text: string): string {
  if (!text || typeof text !== 'string') {
    return text
  }
  
  if (hasJargon(text)) {
    return removeJargon(text)
  }
  
  return text
}

/**
 * Apply jargon removal to object with user-facing fields
 */
export function filterJargonFromResponse(response: any): any {
  if (!response) return response
  
  const filtered = { ...response }
  
  // Common user-facing fields
  const userFacingFields = [
    'content',
    'message',
    'description',
    'title',
    'reason',
    'instructions',
    'clarificationQuestion',
    'error',
    'summary',
  ]
  
  for (const field of userFacingFields) {
    if (filtered[field] && typeof filtered[field] === 'string') {
      filtered[field] = filterJargon(filtered[field])
    }
  }
  
  // Handle arrays of strings
  if (Array.isArray(filtered.instructions)) {
    filtered.instructions = filtered.instructions.map((inst: any) => 
      typeof inst === 'string' ? filterJargon(inst) : inst
    )
  }
  
  // Handle nested objects
  if (filtered.response && typeof filtered.response === 'object') {
    filtered.response = filterJargonFromResponse(filtered.response)
  }
  
  return filtered
}
