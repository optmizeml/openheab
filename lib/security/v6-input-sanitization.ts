/**
 * V6 — Input Sanitization
 * Reject HTML/script injection attempts
 * Max text length 1000 chars
 */

const MAX_TEXT_LENGTH = 1000

/**
 * Sanitize command text (reject HTML/script injection)
 */
export function sanitizeCommandText(text: string): { sanitized: string; valid: boolean; error?: string } {
  if (typeof text !== 'string') {
    return { sanitized: '', valid: false, error: 'Text must be a string' }
  }
  
  if (text.length > MAX_TEXT_LENGTH) {
    return {
      sanitized: '',
      valid: false,
      error: `Text exceeds maximum length (${MAX_TEXT_LENGTH} chars)`,
    }
  }
  
  // Reject HTML/script injection patterns
  const dangerousPatterns = [
    /<script/i,
    /javascript:/i,
    /on\w+\s*=/i, // onclick=, onerror=, etc.
    /<iframe/i,
    /<object/i,
    /<embed/i,
    /<link/i,
    /<meta/i,
  ]
  
  for (const pattern of dangerousPatterns) {
    if (pattern.test(text)) {
      return {
        sanitized: '',
        valid: false,
        error: 'Text contains potentially dangerous content',
      }
    }
  }
  
  // Basic sanitization: strip HTML tags
  const sanitized = text.replace(/<[^>]*>/g, '').trim()
  
  return { sanitized, valid: true }
}
