/**
 * PHASE 9: Advanced Error Recovery
 * 
 * Automatic error recovery with remediation strategies
 */

import { createClient } from '@/lib/supabase/server'
import { recordErrorMetric, recordLog } from './production-observability'

export interface ErrorContext {
  error: Error
  operation: string
  service: string
  userId?: string
  traceId?: string
  retryCount?: number
  metadata?: Record<string, any>
}

export interface RecoveryStrategy {
  type: 'retry' | 'fallback' | 'circuit_break' | 'degrade' | 'escalate'
  action: string
  parameters?: Record<string, any>
  condition?: (context: ErrorContext) => boolean
}

export interface RecoveryResult {
  success: boolean
  strategy: RecoveryStrategy['type']
  action: string
  retryAfter?: number
  degraded?: boolean
  escalated?: boolean
}

/**
 * Determine recovery strategy for an error
 */
export async function determineRecoveryStrategy(
  context: ErrorContext
): Promise<RecoveryStrategy> {
  const error = context.error
  const errorMessage = error.message.toLowerCase()
  const retryCount = context.retryCount || 0

  // Network errors - retry with backoff
  if (
    errorMessage.includes('network') ||
    errorMessage.includes('timeout') ||
    errorMessage.includes('econnreset') ||
    errorMessage.includes('etimedout')
  ) {
    if (retryCount < 3) {
      return {
        type: 'retry',
        action: 'retry_with_backoff',
        parameters: {
          maxRetries: 3,
          baseDelay: 1000,
          maxDelay: 10000,
        },
      }
    }
    return {
      type: 'fallback',
      action: 'use_browser_connector',
    }
  }

  // Rate limit errors - retry after delay
  if (errorMessage.includes('rate limit') || errorMessage.includes('429')) {
    const retryAfter = extractRetryAfter(error) || 60
    return {
      type: 'retry',
      action: 'retry_after_delay',
      parameters: {
        retryAfter,
      },
    }
  }

  // Authentication errors - escalate (user needs to reconnect)
  if (
    errorMessage.includes('unauthorized') ||
    errorMessage.includes('401') ||
    errorMessage.includes('token') ||
    errorMessage.includes('authentication')
  ) {
    return {
      type: 'escalate',
      action: 'require_reconnection',
    }
  }

  // Circuit breaker - degrade to browser
  if (errorMessage.includes('circuit') || errorMessage.includes('breaker')) {
    return {
      type: 'degrade',
      action: 'use_browser_connector',
    }
  }

  // Unknown errors - escalate after max retries
  if (retryCount >= 2) {
    return {
      type: 'escalate',
      action: 'manual_intervention',
    }
  }

  // Default: retry once
  return {
    type: 'retry',
    action: 'retry_once',
    parameters: {
      delay: 1000,
    },
  }
}

/**
 * Execute recovery strategy
 */
export async function executeRecovery(
  context: ErrorContext,
  strategy: RecoveryStrategy
): Promise<RecoveryResult> {
  await recordErrorMetric(context.error, {
    service: context.service,
    operation: context.operation,
    userId: context.userId,
    traceId: context.traceId,
  })

  await recordLog({
    level: 'warn',
    message: `Recovery strategy: ${strategy.type} - ${strategy.action}`,
    service: context.service,
    traceId: context.traceId,
    userId: context.userId,
    fields: {
      operation: context.operation,
      strategy: strategy.type,
      action: strategy.action,
      retryCount: context.retryCount,
    },
  })

  switch (strategy.type) {
    case 'retry':
      return executeRetryStrategy(context, strategy)
    case 'fallback':
      return executeFallbackStrategy(context, strategy)
    case 'circuit_break':
      return executeCircuitBreakStrategy(context, strategy)
    case 'degrade':
      return executeDegradeStrategy(context, strategy)
    case 'escalate':
      return executeEscalateStrategy(context, strategy)
    default:
      return {
        success: false,
        strategy: 'escalate',
        action: 'unknown_strategy',
        escalated: true,
      }
  }
}

async function executeRetryStrategy(
  context: ErrorContext,
  strategy: RecoveryStrategy
): Promise<RecoveryResult> {
  const params = strategy.parameters || {}
  let retryAfter: number | undefined

  if (strategy.action === 'retry_with_backoff') {
    const retryCount = context.retryCount || 0
    const baseDelay = params.baseDelay || 1000
    const maxDelay = params.maxDelay || 10000
    retryAfter = Math.min(baseDelay * Math.pow(2, retryCount), maxDelay)
  } else if (strategy.action === 'retry_after_delay') {
    retryAfter = params.retryAfter || 60
  } else {
    retryAfter = params.delay || 1000
  }

  // Store retry attempt
  await storeRecoveryAttempt(context, strategy, retryAfter)

  return {
    success: true,
    strategy: 'retry',
    action: strategy.action,
    retryAfter,
  }
}

async function executeFallbackStrategy(
  context: ErrorContext,
  strategy: RecoveryStrategy
): Promise<RecoveryResult> {
  await storeRecoveryAttempt(context, strategy)

  return {
    success: true,
    strategy: 'fallback',
    action: strategy.action,
  }
}

async function executeCircuitBreakStrategy(
  context: ErrorContext,
  strategy: RecoveryStrategy
): Promise<RecoveryResult> {
  await storeRecoveryAttempt(context, strategy)

  // Mark circuit as open
  await markCircuitOpen(context.service, context.operation)

  return {
    success: true,
    strategy: 'circuit_break',
    action: strategy.action,
  }
}

async function executeDegradeStrategy(
  context: ErrorContext,
  strategy: RecoveryStrategy
): Promise<RecoveryResult> {
  await storeRecoveryAttempt(context, strategy)

  return {
    success: true,
    strategy: 'degrade',
    action: strategy.action,
    degraded: true,
  }
}

async function executeEscalateStrategy(
  context: ErrorContext,
  strategy: RecoveryStrategy
): Promise<RecoveryResult> {
  await storeRecoveryAttempt(context, strategy)

  // Create escalation ticket
  await createEscalationTicket(context, strategy)

  return {
    success: false,
    strategy: 'escalate',
    action: strategy.action,
    escalated: true,
  }
}

/**
 * Extract retry-after header from error
 */
function extractRetryAfter(error: Error): number | null {
  // Check if error has retry-after information
  const match = error.message.match(/retry.?after[:\s]+(\d+)/i)
  if (match) {
    return parseInt(match[1], 10)
  }
  return null
}

/**
 * Store recovery attempt
 */
async function storeRecoveryAttempt(
  context: ErrorContext,
  strategy: RecoveryStrategy,
  retryAfter?: number
): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('recovery_attempts').insert({
      user_id: context.userId,
      service: context.service,
      operation: context.operation,
      error_type: context.error.constructor.name,
      error_message: context.error.message.substring(0, 500),
      strategy_type: strategy.type,
      strategy_action: strategy.action,
      retry_count: context.retryCount || 0,
      retry_after: retryAfter,
      metadata: context.metadata,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Failed to store recovery attempt:', error)
  }
}

/**
 * Mark circuit as open
 */
async function markCircuitOpen(service: string, operation: string): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('circuit_breakers').upsert(
      {
        service,
        operation,
        state: 'open',
        opened_at: new Date().toISOString(),
        failure_count: 0,
      },
      { onConflict: 'service,operation' }
    )
  } catch (error) {
    console.error('Failed to mark circuit open:', error)
  }
}

/**
 * Create escalation ticket
 */
async function createEscalationTicket(
  context: ErrorContext,
  strategy: RecoveryStrategy
): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('escalation_tickets').insert({
      user_id: context.userId,
      service: context.service,
      operation: context.operation,
      error_type: context.error.constructor.name,
      error_message: context.error.message.substring(0, 1000),
      strategy_type: strategy.type,
      strategy_action: strategy.action,
      status: 'open',
      priority: 'high',
      metadata: context.metadata,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Failed to create escalation ticket:', error)
  }
}

/**
 * Get recovery statistics
 */
export async function getRecoveryStats(
  service?: string,
  startTime?: string,
  endTime?: string
): Promise<{
  totalAttempts: number
  byStrategy: Record<string, number>
  byErrorType: Record<string, number>
  successRate: number
}> {
  try {
    const supabase = await createClient()
    let query = supabase.from('recovery_attempts').select('*')

    if (service) {
      query = query.eq('service', service)
    }
    if (startTime) {
      query = query.gte('created_at', startTime)
    }
    if (endTime) {
      query = query.lte('created_at', endTime)
    }

    const { data } = await query

    if (!data || data.length === 0) {
      return {
        totalAttempts: 0,
        byStrategy: {},
        byErrorType: {},
        successRate: 0,
      }
    }

    const byStrategy: Record<string, number> = {}
    const byErrorType: Record<string, number> = {}

    data.forEach((attempt: any) => {
      byStrategy[attempt.strategy_type] = (byStrategy[attempt.strategy_type] || 0) + 1
      byErrorType[attempt.error_type] = (byErrorType[attempt.error_type] || 0) + 1
    })

    // Calculate success rate (retry/fallback/degrade are considered successful)
    const successful = data.filter(
      (a: any) => ['retry', 'fallback', 'degrade'].includes(a.strategy_type)
    ).length
    const successRate = data.length > 0 ? successful / data.length : 0

    return {
      totalAttempts: data.length,
      byStrategy,
      byErrorType,
      successRate,
    }
  } catch (error) {
    console.error('Failed to get recovery stats:', error)
    return {
      totalAttempts: 0,
      byStrategy: {},
      byErrorType: {},
      successRate: 0,
    }
  }
}
