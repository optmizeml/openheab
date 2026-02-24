/**
 * Consistent API Error Format
 * { ok: false, code, message, details?, requestId }
 */

export interface ApiError {
  ok: false
  code: string
  message: string
  details?: any
  requestId?: string
}

export class ApiErrorResponse extends Error {
  constructor(
    public code: string,
    public message: string,
    public details?: any,
    public requestId?: string,
    public statusCode: number = 400
  ) {
    super(message)
    this.name = 'ApiErrorResponse'
  }

  toJSON(): ApiError {
    return {
      ok: false,
      code: this.code,
      message: this.message,
      details: this.details,
      requestId: this.requestId,
    }
  }
}

export function createApiError(
  code: string,
  message: string,
  details?: any,
  requestId?: string,
  statusCode: number = 400
): ApiErrorResponse {
  return new ApiErrorResponse(code, message, details, requestId, statusCode)
}

// Common error codes
export const ErrorCodes = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  BAD_REQUEST: 'BAD_REQUEST',
} as const
