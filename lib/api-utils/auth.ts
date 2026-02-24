/**
 * API Route Authentication Utilities
 * 
 * Provides auth guards and user extraction for API routes
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export interface AuthenticatedRequest extends NextRequest {
  userId: string
}

/** Only enabled when NODE_ENV=test and TEST_AUTH_BYPASS=1. Used by E2E. */
export function getTestAuthUserId(request: NextRequest): string | null {
  if (process.env.NODE_ENV !== 'test' || process.env.TEST_AUTH_BYPASS !== '1') return null
  return request.headers.get('x-test-user-id')?.trim() || null
}

/**
 * Get authenticated user from request
 * Returns null if not authenticated.
 * In test env with TEST_AUTH_BYPASS=1, accepts x-test-user-id header as userId.
 */
export async function getAuthenticatedUser(request: NextRequest): Promise<{ userId: string } | null> {
  try {
    const testUserId = getTestAuthUserId(request)
    if (testUserId) return { userId: testUserId }

    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    
    if (error || !user) {
      return null
    }
    
    return { userId: user.id }
  } catch (error) {
    return null
  }
}

/**
 * Require authentication - returns error response if not authenticated
 */
export async function requireAuth(request: NextRequest): Promise<{ userId: string } | NextResponse> {
  const auth = await getAuthenticatedUser(request)
  
  if (!auth) {
    return NextResponse.json(
      {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
          requestId: crypto.randomUUID(),
        },
      },
      { status: 401 }
    )
  }
  
  return auth
}

/** Type guard: use after requireAuth(request) to narrow to success. */
export function isAuthSuccess(a: { userId: string } | NextResponse): a is { userId: string } {
  return typeof a === 'object' && a !== null && 'userId' in a && typeof (a as { userId: string }).userId === 'string'
}
