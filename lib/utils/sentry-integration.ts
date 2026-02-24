/**
 * Sentry Integration Utility
 * 
 * Centralized Sentry error tracking and context management
 */

import * as Sentry from '@sentry/nextjs'

export interface ErrorContext {
  userId?: string
  requestId?: string
  runId?: string
  goalId?: string
  threadId?: string
  connectorId?: string
  action?: string
  mode?: string
  domain?: string
  [key: string]: any
}

/**
 * Capture exception with context
 */
export function captureException(
  error: Error | unknown,
  context?: ErrorContext
): string {
  const eventId = Sentry.captureException(error, {
    tags: {
      ...(context?.requestId && { requestId: context.requestId }),
      ...(context?.runId && { runId: context.runId }),
      ...(context?.goalId && { goalId: context.goalId }),
      ...(context?.threadId && { threadId: context.threadId }),
      ...(context?.connectorId && { connectorId: context.connectorId }),
      ...(context?.action && { action: context.action }),
      ...(context?.mode && { mode: context.mode }),
      ...(context?.domain && { domain: context.domain }),
    },
    user: context?.userId ? { id: context.userId } : undefined,
    extra: context,
  })

  return eventId
}

/**
 * Capture message with context
 */
export function captureMessage(
  message: string,
  level: Sentry.SeverityLevel = 'info',
  context?: ErrorContext
): string {
  const eventId = Sentry.captureMessage(message, {
    level,
    tags: {
      ...(context?.requestId && { requestId: context.requestId }),
      ...(context?.runId && { runId: context.runId }),
      ...(context?.goalId && { goalId: context.goalId }),
      ...(context?.threadId && { threadId: context.threadId }),
      ...(context?.connectorId && { connectorId: context.connectorId }),
      ...(context?.action && { action: context.action }),
      ...(context?.mode && { mode: context.mode }),
      ...(context?.domain && { domain: context.domain }),
    },
    user: context?.userId ? { id: context.userId } : undefined,
    extra: context,
  })

  return eventId
}

/**
 * Set user context for all subsequent events
 */
export function setUserContext(userId: string, email?: string, username?: string): void {
  Sentry.setUser({
    id: userId,
    email,
    username,
  })
}

/**
 * Clear user context
 */
export function clearUserContext(): void {
  Sentry.setUser(null)
}

/**
 * Add breadcrumb for debugging (Phase 12: timeline events)
 */
export function addBreadcrumb(
  message: string,
  category?: string,
  level: Sentry.SeverityLevel = 'info',
  data?: Record<string, any>
): void {
  Sentry.addBreadcrumb({
    message,
    category: category || 'default',
    level,
    data: data ? redactPII(data) : undefined,
    timestamp: Date.now() / 1000,
  })
}

/** Redact known PII keys from breadcrumb data (no secrets in logs) */
function redactPII(data: Record<string, any>): Record<string, any> {
  const keys = ['email', 'password', 'token', 'body', 'content']
  const out = { ...data }
  for (const k of Object.keys(out)) {
    if (keys.some((p) => k.toLowerCase().includes(p))) out[k] = '[redacted]'
  }
  return out
}

/** Breadcrumb: router decision */
export function breadcrumbRouter(mode: string, domain: string, confidence?: number): void {
  addBreadcrumb(`Router: ${mode} / ${domain}`, 'router', 'info', { mode, domain, confidence })
}

/** Breadcrumb: permission prompt / approval */
export function breadcrumbPermission(scope: string, granted: boolean): void {
  addBreadcrumb(`Permission: ${scope} ${granted ? 'granted' : 'denied'}`, 'permission', 'info', { scope, granted })
}

/** Breadcrumb: execution step */
export function breadcrumbExecution(step: string, runId?: string, allowExecution?: boolean): void {
  addBreadcrumb(`Execution: ${step}`, 'execution', 'info', { step, runId, allowExecution })
}

/** Breadcrumb: needs-you pause / resume */
export function breadcrumbNeedsYou(runId: string, reason: string, resumed?: boolean): void {
  addBreadcrumb(resumed ? `Resume: ${runId}` : `Needs-you: ${reason}`, 'needs-you', 'info', { runId, reason, resumed })
}

/**
 * Set context for current scope
 */
export function setContext(key: string, context: Record<string, any>): void {
  Sentry.setContext(key, context)
}

/**
 * Start a transaction for performance monitoring
 */
export function startTransaction(
  name: string,
  op: string,
  context?: ErrorContext
): any {
  // Sentry v8+ uses different API
  // For now, return a mock transaction object
  return {
    finish: () => {},
    setTag: () => {},
    setData: () => {},
  }
}

/**
 * Wrap async function with error tracking
 */
export function withErrorTracking<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  context?: ErrorContext
): T {
  return (async (...args: Parameters<T>) => {
    try {
      return await fn(...args)
    } catch (error) {
      captureException(error, context)
      throw error
    }
  }) as T
}

/**
 * Track performance metric
 */
export function trackPerformance(
  name: string,
  duration: number,
  context?: ErrorContext
): void {
  // Sentry v8+ uses different metrics API
  // For now, just log
  console.log(`[Performance] ${name}: ${duration}ms`, context)
}
