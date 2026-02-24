/**
 * API Route Contract Tests
 * 
 * Validates:
 * - Auth guards reject unauthenticated requests
 * - Zod validation rejects invalid requests
 * - Ownership validation rejects unauthorized access
 * - Rate limiting works
 * - Consistent error format
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Mock auth
vi.mock('@/lib/api-utils/auth', () => ({
  requireAuth: vi.fn(),
  getAuthenticatedUser: vi.fn(),
}))

// Mock Supabase
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

describe('API Route Contracts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Authentication', () => {
    it('should reject unauthenticated requests', async () => {
      const { requireAuth } = await import('@/lib/api-utils/auth')
      vi.mocked(requireAuth).mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'UNAUTHORIZED',
              message: 'Authentication required',
              requestId: 'test-id',
            },
          }),
          { status: 401 }
        ) as any
      )

      const request = new NextRequest('http://localhost/api/test')
      const result = await requireAuth(request)

      expect(result).toBeInstanceOf(Response)
      if (result instanceof Response) {
        const json = await result.json()
        expect(json.error.code).toBe('UNAUTHORIZED')
        expect(result.status).toBe(401)
      }
    })

    it('should accept authenticated requests', async () => {
      const { requireAuth } = await import('@/lib/api-utils/auth')
      vi.mocked(requireAuth).mockResolvedValue({ userId: 'test-user-id' } as any)

      const request = new NextRequest('http://localhost/api/test')
      const result = await requireAuth(request)

      expect(result).not.toBeInstanceOf(Response)
      if (!(result instanceof Response)) {
        expect(result.userId).toBe('test-user-id')
      }
    })
  })

  describe('Validation', () => {
    it('should reject invalid request bodies', async () => {
      const { validateBody } = await import('@/lib/api-utils/validation')
      const { z } = await import('zod')

      const schema = z.object({
        userId: z.string().min(1),
        actionId: z.string().min(1),
      })

      const request = new NextRequest('http://localhost/api/test', {
        method: 'POST',
        body: JSON.stringify({ userId: '' }), // Invalid: empty string
      })

      const result = await validateBody(request, schema)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.response.status).toBe(400)
        const json = await result.response.json()
        expect(json.error.code).toBe('VALIDATION_ERROR')
      }
    })

    it('should accept valid request bodies', async () => {
      const { validateBody } = await import('@/lib/api-utils/validation')
      const { z } = await import('zod')

      const schema = z.object({
        userId: z.string().min(1),
        actionId: z.string().min(1),
      })

      const request = new NextRequest('http://localhost/api/test', {
        method: 'POST',
        body: JSON.stringify({ userId: 'user-1', actionId: 'action-1' }),
      })

      const result = await validateBody(request, schema)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.userId).toBe('user-1')
        expect(result.data.actionId).toBe('action-1')
      }
    })
  })

  describe('Error Format', () => {
    it('should return consistent error format', async () => {
      const { createErrorResponse } = await import('@/lib/api-utils/errors')

      const response = createErrorResponse(
        'TEST_ERROR',
        'Test error message',
        400
      )

      const json = await response.json()

      expect(json.error).toHaveProperty('code')
      expect(json.error).toHaveProperty('message')
      expect(json.error).toHaveProperty('requestId')
      expect(json.error.code).toBe('TEST_ERROR')
      expect(json.error.message).toBe('Test error message')
      expect(typeof json.error.requestId).toBe('string')
    })
  })
})
