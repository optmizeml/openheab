/**
 * Goals API Contract Tests
 * 
 * PHASE 6: Contract tests for goals API routes
 * 
 * Validates:
 * - Auth guards reject unauthenticated requests
 * - Zod validation rejects invalid payloads
 * - Ownership validation rejects wrong owner
 * - Rate limiting works
 * - Consistent error format
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Mock dependencies
vi.mock('@/lib/api-utils/auth', () => ({
  requireAuth: vi.fn(),
}))

vi.mock('@/lib/api-utils/validation', () => ({
  validateBody: vi.fn(),
  validateQuery: vi.fn(),
}))

vi.mock('@/lib/api-utils/ownership', () => ({
  verifyGoalOwnership: vi.fn(),
  verifyRunOwnership: vi.fn(),
  verifyStepOwnership: vi.fn(),
}))

vi.mock('@/lib/api-utils/rate-limit', () => ({
  checkRateLimit: vi.fn(),
}))

vi.mock('@/lib/api-utils/idempotency', () => ({
  checkIdempotency: vi.fn(),
  storeIdempotencyResult: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

vi.mock('@/lib/executeos/engine', () => ({
  emitEvent: vi.fn(),
}))

describe('Goals API Contracts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('POST /api/goals/[id]/stop', () => {
    it('should reject unauthenticated requests', async () => {
      const { requireAuth } = await import('@/lib/api-utils/auth')
      const { NextResponse } = await import('next/server')
      vi.mocked(requireAuth).mockResolvedValue(
        NextResponse.json(
          {
            error: {
              code: 'UNAUTHORIZED',
              message: 'Authentication required',
              requestId: 'test-id',
            },
          },
          { status: 401 }
        ) as any
      )

      const request = new NextRequest('http://localhost/api/goals/test-id/stop', {
        method: 'POST',
      })

      const { POST } = await import('@/app/api/goals/[id]/stop/route')
      const result = await POST(request, { params: { id: 'test-id' } })

      expect(result.status).toBe(401)
      const json = await result.json()
      expect(json.error.code).toBe('UNAUTHORIZED')
    })

    it('should reject invalid request body', async () => {
      const { requireAuth } = await import('@/lib/api-utils/auth')
      const { validateBody } = await import('@/lib/api-utils/validation')
      const { checkRateLimit } = await import('@/lib/api-utils/rate-limit')
      const { NextResponse } = await import('next/server')

      vi.mocked(requireAuth).mockResolvedValue({ userId: 'test-user' } as any)
      vi.mocked(checkRateLimit).mockReturnValue({
        allowed: true,
        remaining: 10,
        resetAt: Date.now() + 60000,
      })
      vi.mocked(validateBody).mockResolvedValue({
        success: false,
        response: NextResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Invalid request body',
              requestId: 'test-id',
            },
          },
          { status: 400 }
        ),
      } as any)

      const request = new NextRequest('http://localhost/api/goals/test-id/stop', {
        method: 'POST',
        body: JSON.stringify({ invalid: 'data' }),
      })

      const { POST } = await import('@/app/api/goals/[id]/stop/route')
      const result = await POST(request, { params: { id: 'test-id' } })

      expect(result.status).toBe(400)
      const json = await result.json()
      expect(json.error.code).toBe('VALIDATION_ERROR')
    })

    it('should reject requests for goals not owned by user', async () => {
      const { requireAuth } = await import('@/lib/api-utils/auth')
      const { validateBody } = await import('@/lib/api-utils/validation')
      const { verifyGoalOwnership } = await import('@/lib/api-utils/ownership')
      const { checkRateLimit } = await import('@/lib/api-utils/rate-limit')

      vi.mocked(requireAuth).mockResolvedValue({ userId: 'test-user' } as any)
      vi.mocked(validateBody).mockResolvedValue({
        success: true,
        data: { idempotencyKey: undefined },
      } as any)
      vi.mocked(checkRateLimit).mockReturnValue({
        allowed: true,
        remaining: 10,
        resetAt: Date.now() + 60000,
      })
      vi.mocked(verifyGoalOwnership).mockResolvedValue(false)

      const request = new NextRequest('http://localhost/api/goals/other-user-goal/stop', {
        method: 'POST',
        body: JSON.stringify({}),
      })

      const { POST } = await import('@/app/api/goals/[id]/stop/route')
      const result = await POST(request, { params: { id: 'other-user-goal' } })

      expect(result.status).toBe(403)
      const json = await result.json()
      expect(json.error.code).toBe('FORBIDDEN')
      expect(json.error.message).toContain('does not belong to you')
    })

    it('should enforce rate limiting', async () => {
      const { requireAuth } = await import('@/lib/api-utils/auth')
      const { validateBody } = await import('@/lib/api-utils/validation')
      const { checkRateLimit } = await import('@/lib/api-utils/rate-limit')

      vi.mocked(requireAuth).mockResolvedValue({ userId: 'test-user' } as any)
      vi.mocked(validateBody).mockResolvedValue({
        success: true,
        data: { idempotencyKey: undefined },
      } as any)
      vi.mocked(checkRateLimit).mockReturnValue({
        allowed: false,
        remaining: 0,
        resetAt: Date.now() + 60000,
      })

      const request = new NextRequest('http://localhost/api/goals/test-id/stop', {
        method: 'POST',
        body: JSON.stringify({}),
      })

      const { POST } = await import('@/app/api/goals/[id]/stop/route')
      const result = await POST(request, { params: { id: 'test-id' } })

      expect(result.status).toBe(429)
      const json = await result.json()
      expect(json.error.code).toBe('RATE_LIMIT_EXCEEDED')
    })

    it('should return consistent error format', async () => {
      const { requireAuth } = await import('@/lib/api-utils/auth')
      const { validateBody } = await import('@/lib/api-utils/validation')
      const { verifyGoalOwnership } = await import('@/lib/api-utils/ownership')
      const { checkRateLimit } = await import('@/lib/api-utils/rate-limit')

      vi.mocked(requireAuth).mockResolvedValue({ userId: 'test-user' } as any)
      vi.mocked(validateBody).mockResolvedValue({
        success: true,
        data: { idempotencyKey: undefined },
      } as any)
      vi.mocked(checkRateLimit).mockReturnValue({
        allowed: true,
        remaining: 10,
        resetAt: Date.now() + 60000,
      })
      vi.mocked(verifyGoalOwnership).mockResolvedValue(false)

      const request = new NextRequest('http://localhost/api/goals/test-id/stop', {
        method: 'POST',
        body: JSON.stringify({}),
      })

      const { POST } = await import('@/app/api/goals/[id]/stop/route')
      const result = await POST(request, { params: { id: 'test-id' } })

      const json = await result.json()
      expect(json.error).toHaveProperty('code')
      expect(json.error).toHaveProperty('message')
      expect(json.error).toHaveProperty('requestId')
      expect(typeof json.error.requestId).toBe('string')
    })
  })
})
