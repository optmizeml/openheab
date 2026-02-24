/**
 * V8 — Security Lock
 * Global security enforcement
 */

import type { NextRequest } from 'next/server'
import { checkRateLimit } from '@/lib/security/v6-rate-limiting'

export const MAX_COMMAND_INPUT_LENGTH = 500

/**
 * Validate command input (max length, strip HTML, no markdown injection)
 */
export function validateCommandInput(text: string): {
  valid: boolean
  sanitized?: string
  error?: string
} {
  if (typeof text !== 'string') {
    return { valid: false, error: 'Input must be a string' }
  }
  
  if (text.length > MAX_COMMAND_INPUT_LENGTH) {
    return {
      valid: false,
      error: `Input exceeds maximum length (${MAX_COMMAND_INPUT_LENGTH} chars)`,
    }
  }
  
  // Strip HTML
  let sanitized = text.replace(/<[^>]*>/g, '')
  
  // Strip markdown injection patterns
  sanitized = sanitized
    .replace(/```[\s\S]*?```/g, '') // Code blocks
    .replace(/`[^`]*`/g, '') // Inline code
    .replace(/\[([^\]]*)\]\([^\)]*\)/g, '$1') // Links
    .replace(/#{1,6}\s/g, '') // Headers
    .replace(/\*\*([^*]*)\*\*/g, '$1') // Bold
    .replace(/\*([^*]*)\*/g, '$1') // Italic
  
  return { valid: true, sanitized: sanitized.trim() }
}

/**
 * Check rate limit for command intake (10/min/IP)
 */
export function checkCommandRateLimit(request: NextRequest): {
  allowed: boolean
  remaining?: number
  resetAt?: number
} {
  // Use existing rate limiting with stricter limit
  const result = checkRateLimit(request)
  
  // Override limit to 10/min for commands
  const COMMAND_RATE_LIMIT = 10
  const rateLimitStore = (global as any).commandRateLimitStore || new Map()
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
             request.headers.get('x-real-ip') || 
             'unknown'
  
  const now = Date.now()
  const entry = rateLimitStore.get(ip)
  
  if (!entry || entry.resetAt < now) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + 60000 })
    return { allowed: true, remaining: COMMAND_RATE_LIMIT - 1, resetAt: now + 60000 }
  }
  
  if (entry.count >= COMMAND_RATE_LIMIT) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt }
  }
  
  entry.count++
  rateLimitStore.set(ip, entry)
  ;(global as any).commandRateLimitStore = rateLimitStore
  
  return {
    allowed: true,
    remaining: COMMAND_RATE_LIMIT - entry.count,
    resetAt: entry.resetAt,
  }
}

/**
 * Check CSRF token for POST requests
 */
export async function verifyCSRFTokenV8(request: NextRequest): Promise<{
  valid: boolean
  error?: string
}> {
  if (request.method !== 'POST') {
    return { valid: true }
  }
  
  const token = request.headers.get('x-csrf-token')
  const origin = request.headers.get('origin')
  
  // In production, verify token against session
  // For now, basic origin check
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  
  if (origin && origin !== expectedOrigin) {
    return {
      valid: false,
      error: 'Invalid origin',
    }
  }
  
  return { valid: true }
}
