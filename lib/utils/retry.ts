// Standardized retry wrapper with exponential backoff + jitter for external APIs
// Handles transient errors, rate limits, and permanent failures

export type ErrorCategory = 'transient' | 'auth' | 'permanent' | 'rate_limit'

export interface RetryOptions {
  maxRetries?: number // Default: 3
  initialDelayMs?: number // Default: 1000
  maxDelayMs?: number // Default: 30000
  backoffMultiplier?: number // Default: 2
  jitterMs?: number // Default: 100-500 random
  retryableStatuses?: number[] // HTTP status codes to retry. Default: [429, 500, 502, 503, 504]
  onRetry?: (attempt: number, error: Error, delayMs: number) => void
}

export interface RetryResult<T> {
  success: boolean
  data?: T
  error?: Error
  attempts: number
  finalCategory?: ErrorCategory
}

/**
 * Categorize error for appropriate handling
 */
export function categorizeError(error: any): ErrorCategory {
  // Check for rate limit headers or status codes
  if (error?.response?.status === 429 || error?.code === '429') {
    return 'rate_limit'
  }

  // Check for auth errors
  if (
    error?.response?.status === 401 ||
    error?.response?.status === 403 ||
    error?.code === '401' ||
    error?.code === '403' ||
    error?.message?.toLowerCase().includes('unauthorized') ||
    error?.message?.toLowerCase().includes('authentication') ||
    error?.message?.toLowerCase().includes('invalid token')
  ) {
    return 'auth'
  }

  // Check for transient errors (network, timeouts, 5xx)
  if (
    error?.code === 'ECONNRESET' ||
    error?.code === 'ETIMEDOUT' ||
    error?.code === 'ENOTFOUND' ||
    error?.code === 'ECONNREFUSED' ||
    error?.response?.status === 500 ||
    error?.response?.status === 502 ||
    error?.response?.status === 503 ||
    error?.response?.status === 504 ||
    error?.response?.status === 408
  ) {
    return 'transient'
  }

  // Default to permanent for everything else (4xx except 429/401/403)
  return 'permanent'
}

/**
 * Calculate delay with exponential backoff and jitter
 */
function calculateDelay(attempt: number, options: Required<RetryOptions>): number {
  const exponentialDelay = options.initialDelayMs * Math.pow(options.backoffMultiplier, attempt)
  const cappedDelay = Math.min(exponentialDelay, options.maxDelayMs)
  
  // Add random jitter to prevent thundering herd
  const jitter = Math.floor(Math.random() * options.jitterMs) + 100
  return cappedDelay + jitter
}

/**
 * Extract retry-after header from rate limit errors
 */
function extractRetryAfter(error: any): number | null {
  const headers = error?.response?.headers || error?.headers || {}
  const retryAfter = headers['retry-after'] || headers['Retry-After']
  
  if (retryAfter) {
    const seconds = parseInt(retryAfter, 10)
    if (!isNaN(seconds)) {
      return seconds * 1000 // Convert to milliseconds
    }
  }
  
  return null
}

/**
 * Sleep utility
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Retry wrapper with exponential backoff and jitter
 * 
 * @param fn - Async function to retry
 * @param options - Retry configuration
 * @returns Result with success flag, data, error, and attempt count
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<RetryResult<T>> {
  const opts: Required<RetryOptions> = {
    maxRetries: options.maxRetries ?? 3,
    initialDelayMs: options.initialDelayMs ?? 1000,
    maxDelayMs: options.maxDelayMs ?? 30000,
    backoffMultiplier: options.backoffMultiplier ?? 2,
    jitterMs: options.jitterMs ?? 500,
    retryableStatuses: options.retryableStatuses ?? [429, 500, 502, 503, 504, 408],
    onRetry: options.onRetry ?? (() => {}),
  }

  let lastError: Error | undefined = undefined
  let lastCategory: ErrorCategory = 'permanent'

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      const result = await fn()
      return {
        success: true,
        data: result,
        attempts: attempt + 1,
      }
    } catch (error: any) {
      lastError = error
      lastCategory = categorizeError(error)

      // Don't retry permanent errors or auth errors (need reconnection)
      if (lastCategory === 'permanent' || lastCategory === 'auth') {
        return {
          success: false,
          error: lastError,
          attempts: attempt + 1,
          finalCategory: lastCategory,
        }
      }

      // Don't retry on last attempt
      if (attempt >= opts.maxRetries) {
        return {
          success: false,
          error: lastError,
          attempts: attempt + 1,
          finalCategory: lastCategory,
        }
      }

      // Calculate delay (use retry-after header for rate limits if available)
      let delayMs = calculateDelay(attempt, opts)
      if (lastCategory === 'rate_limit') {
        const retryAfter = extractRetryAfter(error)
        if (retryAfter) {
          delayMs = Math.max(delayMs, retryAfter) // Use retry-after if longer than calculated delay
        }
      }

      // Call retry callback
      if (opts.onRetry && lastError) {
        opts.onRetry(attempt + 1, lastError, delayMs)
      }

      // Wait before retrying
      await sleep(delayMs)
    }
  }

  // Should never reach here, but TypeScript needs it
  return {
    success: false,
    error: lastError || new Error('Retry exhausted'),
    attempts: opts.maxRetries + 1,
    finalCategory: lastCategory,
  }
}

/**
 * Retry wrapper specifically for Google APIs (Gmail, Calendar)
 */
export async function withGoogleApiRetry<T>(
  fn: () => Promise<T>,
  onRetry?: (attempt: number, error: Error, delayMs: number) => void
): Promise<RetryResult<T>> {
  return withRetry(fn, {
    maxRetries: 3,
    initialDelayMs: 1000,
    maxDelayMs: 30000,
    backoffMultiplier: 2,
    jitterMs: 500,
    retryableStatuses: [429, 500, 502, 503, 504, 408],
    onRetry,
  })
}

/**
 * Retry wrapper specifically for Slack API
 */
export async function withSlackApiRetry<T>(
  fn: () => Promise<T>,
  onRetry?: (attempt: number, error: Error, delayMs: number) => void
): Promise<RetryResult<T>> {
  return withRetry(fn, {
    maxRetries: 3,
    initialDelayMs: 1000,
    maxDelayMs: 60000, // Slack can have longer rate limits
    backoffMultiplier: 2,
    jitterMs: 500,
    retryableStatuses: [429, 500, 502, 503, 504, 408],
    onRetry,
  })
}
