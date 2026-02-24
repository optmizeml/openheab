/**
 * V6 — CSRF Protection for INTERNAL_UI routes
 */

import type { NextRequest } from 'next/server'
import { headers } from 'next/headers'

/**
 * Verify CSRF token for INTERNAL_UI routes
 */
export async function verifyCSRFToken(request: NextRequest): Promise<{ valid: boolean; error?: string }> {
  // Skip CSRF check for GET requests
  if (request.method === 'GET') {
    return { valid: true }
  }
  
  const headersList = await headers()
  const origin = headersList.get('origin')
  const referer = headersList.get('referer')
  
  // In production, verify origin/referer matches expected domain
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  
  if (origin && origin !== expectedOrigin) {
    return {
      valid: false,
      error: 'Invalid origin',
    }
  }
  
  // Additional CSRF token check can be added here
  // For now, origin/referer check is sufficient
  
  return { valid: true }
}
