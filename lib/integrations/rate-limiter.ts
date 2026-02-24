/**
 * PHASE 4: Rate Limiting
 * 
 * Per API key:
 * - requests per minute
 * - executions per hour
 */

import { createClient } from '@/lib/supabase/server'
import { APIKey } from './api-auth'

export interface RateLimitResult {
  allowed: boolean
  reason?: string
  retryAfter?: number
  remaining?: number
}

/**
 * Check rate limit for API key
 */
export async function checkRateLimit(
  apiKey: APIKey,
  endpoint: string,
  isExecution: boolean = false
): Promise<RateLimitResult> {
  const supabase = await createClient()
  const now = new Date()
  
  if (isExecution) {
    // Check executions per hour
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000)
    
    const { count: executionCount } = await supabase
      .from('execution_runs')
      .select('*', { count: 'exact', head: true })
      .eq('metadata->>source', 'external_system')
      .eq('metadata->>api_key_id', apiKey.id)
      .gte('created_at', hourAgo.toISOString())
    
    if ((executionCount || 0) >= apiKey.rateLimitPerHour) {
      return {
        allowed: false,
        reason: `Rate limit exceeded: ${apiKey.rateLimitPerHour} executions per hour`,
        retryAfter: 3600, // 1 hour
        remaining: 0,
      }
    }
    
    return {
      allowed: true,
      remaining: apiKey.rateLimitPerHour - (executionCount || 0),
    }
  } else {
    // Check requests per minute
    const minuteAgo = new Date(now.getTime() - 60 * 1000)
    
    const { count: requestCount } = await supabase
      .from('api_usage_logs')
      .select('*', { count: 'exact', head: true })
      .eq('api_key_id', apiKey.id)
      .gte('created_at', minuteAgo.toISOString())
    
    if ((requestCount || 0) >= apiKey.rateLimitPerMinute) {
      return {
        allowed: false,
        reason: `Rate limit exceeded: ${apiKey.rateLimitPerMinute} requests per minute`,
        retryAfter: 60, // 1 minute
        remaining: 0,
      }
    }
    
    return {
      allowed: true,
      remaining: apiKey.rateLimitPerMinute - (requestCount || 0),
    }
  }
}

/**
 * Log API usage
 */
export async function logAPIUsage(
  apiKeyId: string,
  endpoint: string,
  method: string,
  statusCode: number,
  responseTimeMs: number
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('api_usage_logs')
    .insert({
      api_key_id: apiKeyId,
      endpoint,
      method,
      status_code: statusCode,
      response_time_ms: responseTimeMs,
    })
}
