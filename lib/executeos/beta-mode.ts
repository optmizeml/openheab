/**
 * Closed Beta Mode
 * Phase 1: Lock product for closed beta testing
 */

import { getEnv } from '@/lib/env'

/**
 * Check if closed beta mode is enabled
 */
export function isClosedBetaEnabled(): boolean {
  try {
    const env = getEnv()
    return env.CLOSED_BETA === 'true'
  } catch {
    return false
  }
}

/**
 * Get closed beta allowlist (comma-separated emails)
 */
export function getClosedBetaAllowlist(): string[] {
  try {
    const env = getEnv()
    const allowlist = env.CLOSED_BETA_ALLOWLIST || ''
    return allowlist
      .split(',')
      .map(email => email.trim().toLowerCase())
      .filter(email => email.length > 0)
  } catch {
    return []
  }
}

/**
 * Check if user email is on closed beta allowlist
 */
export function isUserOnAllowlist(userEmail: string | null | undefined): boolean {
  if (!userEmail) return false
  
  const allowlist = getClosedBetaAllowlist()
  if (allowlist.length === 0) {
    // If no allowlist configured, allow all (for development)
    return true
  }
  
  return allowlist.includes(userEmail.toLowerCase())
}

/**
 * Check if signup should be allowed
 * Returns { allowed: boolean, reason?: string }
 */
export function checkSignupAllowed(userEmail: string): { allowed: boolean; reason?: string } {
  if (!isClosedBetaEnabled()) {
    return { allowed: true }
  }
  
  if (!isUserOnAllowlist(userEmail)) {
    return {
      allowed: false,
      reason: 'Closed beta access is limited. Please contact us for an invite.',
    }
  }
  
  return { allowed: true }
}

/**
 * Anonymize user ID for beta logging
 * Returns first 8 chars + last 4 chars (e.g., "abc12345...xyz9")
 */
export function anonymizeUserId(userId: string): string {
  if (userId.length <= 12) {
    return userId.substring(0, 4) + '...' + userId.substring(userId.length - 2)
  }
  return userId.substring(0, 8) + '...' + userId.substring(userId.length - 4)
}
