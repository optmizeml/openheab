/**
 * API Route Validation Utilities
 * 
 * Provides zod schema validation for API routes
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

export interface ValidationError {
  code: 'VALIDATION_ERROR'
  message: string
  requestId: string
  details?: Record<string, string[]>
}

/**
 * Validate request body with zod schema
 */
export function validateBody<T extends z.ZodTypeAny>(
  request: NextRequest,
  schema: T
): Promise<{ success: true; data: z.output<T> } | { success: false; response: NextResponse }> {
  return request.json().then(
    (body) => {
      const result = schema.safeParse(body)
      
      if (!result.success) {
        const requestId = crypto.randomUUID()
        return {
          success: false as const,
          response: NextResponse.json(
            {
              error: {
                code: 'VALIDATION_ERROR' as const,
                message: 'Invalid request body',
                requestId,
                details: result.error.flatten().fieldErrors,
              },
            },
            { status: 400 }
          ),
        }
      }
      
      return { success: true as const, data: result.data }
    },
    () => {
      const requestId = crypto.randomUUID()
      return {
        success: false as const,
        response: NextResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR' as const,
              message: 'Invalid JSON in request body',
              requestId,
            },
          },
          { status: 400 }
        ),
      }
    }
  )
}

/**
 * Validate query parameters with zod schema
 */
export function validateQuery<T extends z.ZodTypeAny>(
  request: NextRequest,
  schema: T
): { success: true; data: z.output<T> } | { success: false; response: NextResponse } {
  const params = Object.fromEntries(request.nextUrl.searchParams.entries())
  const result = schema.safeParse(params)
  
  if (!result.success) {
    const requestId = crypto.randomUUID()
    return {
      success: false as const,
      response: NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR' as const,
            message: 'Invalid query parameters',
            requestId,
            details: result.error.flatten().fieldErrors,
          },
        },
        { status: 400 }
      ),
    }
  }
  
  return { success: true as const, data: result.data }
}
