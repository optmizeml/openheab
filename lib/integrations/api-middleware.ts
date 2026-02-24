/**
 * API Middleware for Authentication and Rate Limiting
 */

import { NextRequest, NextResponse } from 'next/server'
import { verifyAPIKey } from './api-auth'
import { checkRateLimit, logAPIUsage } from './rate-limiter'

export interface AuthenticatedRequest extends NextRequest {
  apiKey?: {
    id: string
    organizationId: string
    name: string
  }
}

/**
 * Middleware to authenticate API requests
 */
export async function authenticateAPIRequest(
  request: NextRequest
): Promise<{ apiKey: any; response?: NextResponse }> {
  const authHeader = request.headers.get('authorization')
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      apiKey: null,
      response: NextResponse.json(
        { error: 'Missing or invalid Authorization header' },
        { status: 401 }
      ),
    }
  }
  
  const key = authHeader.substring(7)
  const apiKey = await verifyAPIKey(key)
  
  if (!apiKey) {
    return {
      apiKey: null,
      response: NextResponse.json(
        { error: 'Invalid API key' },
        { status: 401 }
      ),
    }
  }
  
  return { apiKey }
}

/**
 * Middleware to check rate limits
 */
export async function checkAPIRateLimit(
  apiKey: any,
  endpoint: string,
  isExecution: boolean = false
): Promise<{ allowed: boolean; response?: NextResponse }> {
  const rateLimit = await checkRateLimit(apiKey, endpoint, isExecution)
  
  if (!rateLimit.allowed) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error: rateLimit.reason,
          retryAfter: rateLimit.retryAfter,
        },
        {
          status: 429,
          headers: {
            'Retry-After': rateLimit.retryAfter?.toString() || '60',
            'X-RateLimit-Remaining': '0',
          },
        }
      ),
    }
  }
  
  return { allowed: true }
}

/**
 * Log API usage
 */
export async function logAPIRequest(
  apiKeyId: string,
  endpoint: string,
  method: string,
  statusCode: number,
  startTime: number
): Promise<void> {
  const responseTimeMs = Date.now() - startTime
  await logAPIUsage(apiKeyId, endpoint, method, statusCode, responseTimeMs)
}
