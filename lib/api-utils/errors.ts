/**
 * API Route Error Utilities
 * 
 * Consistent error format for all API routes
 * PHASE 5: API Hardening - Standardized error format
 */

import { NextResponse } from 'next/server'

export interface ApiError {
  code: string
  message: string
  requestId: string
  details?: Record<string, any>
}

/**
 * Create standardized error response
 */
export function createErrorResponse(
  code: string,
  message: string,
  status: number = 500,
  details?: Record<string, any>
): NextResponse {
  const requestId = crypto.randomUUID()
  
  return NextResponse.json(
    {
      error: {
        code,
        message,
        requestId,
        ...(details && { details }),
      },
    },
    { status }
  )
}

/**
 * Create success response with optional metadata
 */
export function createSuccessResponse<T>(
  data: T,
  status: number = 200,
  metadata?: Record<string, any>
): NextResponse {
  return NextResponse.json(
    {
      ...(metadata && { ...metadata }),
      data,
    },
    { status }
  )
}
