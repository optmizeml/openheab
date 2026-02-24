/**
 * Reliability Hardening
 * 
 * PHASE 6: Timeouts, Retries, Circuit Breakers
 * 
 * - Strict timeouts for each stage
 * - Retries with jitter for transient failures
 * - Circuit breaker when model/API failing
 * - Typed error codes and calm user messages
 */

export interface TimeoutOptions {
  timeoutMs: number
  errorMessage?: string
}

export interface RetryOptions {
  maxRetries: number
  baseDelayMs: number
  maxDelayMs: number
  retryableErrors?: string[]
}

export interface CircuitBreakerState {
  failures: number
  lastFailureTime: number
  state: 'closed' | 'open' | 'half-open'
}

// Circuit breaker state per service
const circuitBreakers = new Map<string, CircuitBreakerState>()

/**
 * Execute with timeout
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  options: TimeoutOptions
): Promise<T> {
  const { timeoutMs, errorMessage = 'Operation timed out' } = options

  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(errorMessage)), timeoutMs)
    ),
  ])
}

/**
 * Execute with retry and jitter
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  const {
    maxRetries,
    baseDelayMs,
    maxDelayMs,
    retryableErrors = ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'ECONNREFUSED'],
  } = options

  let lastError: Error | null = null

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error: any) {
      lastError = error

      // Check if error is retryable
      const isRetryable =
        retryableErrors.some((code) => error.code === code) ||
        error.message?.includes('timeout') ||
        error.message?.includes('network')

      if (!isRetryable || attempt === maxRetries) {
        // Capture non-retryable errors in Sentry
        if (attempt === maxRetries) {
          const { captureException } = await import('@/lib/utils/sentry-integration')
          captureException(error, {
            action: 'retry_exhausted',
            attempts: attempt + 1,
            maxRetries,
          })
        }
        throw error
      }

      // Calculate delay with exponential backoff and jitter
      const exponentialDelay = baseDelayMs * Math.pow(2, attempt)
      const jitter = Math.random() * 0.3 * exponentialDelay // 30% jitter
      const delay = Math.min(exponentialDelay + jitter, maxDelayMs)

      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }

  throw lastError || new Error('Retry failed')
}

/**
 * Check circuit breaker state
 */
export function checkCircuitBreaker(service: string): boolean {
  const breaker = circuitBreakers.get(service) || {
    failures: 0,
    lastFailureTime: 0,
    state: 'closed' as const,
  }

  const now = Date.now()
  const failureThreshold = 5
  const openDuration = 60000 // 1 minute

  // Reset if open for long enough
  if (breaker.state === 'open' && now - breaker.lastFailureTime > openDuration) {
    breaker.state = 'half-open'
    breaker.failures = 0
  }

  // Allow request if closed or half-open
  return breaker.state !== 'open'
}

/**
 * Record circuit breaker failure
 */
export function recordCircuitBreakerFailure(service: string): void {
  const breaker = circuitBreakers.get(service) || {
    failures: 0,
    lastFailureTime: 0,
    state: 'closed' as const,
  }

  breaker.failures++
  breaker.lastFailureTime = Date.now()

  if (breaker.failures >= 5) {
    breaker.state = 'open'
  }

  circuitBreakers.set(service, breaker)
}

/**
 * Record circuit breaker success
 */
export function recordCircuitBreakerSuccess(service: string): void {
  const breaker = circuitBreakers.get(service)
  if (breaker) {
    breaker.failures = 0
    breaker.state = 'closed'
    circuitBreakers.set(service, breaker)
  }
}

/**
 * Get user-friendly error message
 */
export function getUserFriendlyError(error: Error | unknown): string {
  if (error instanceof Error) {
    // Timeout errors
    if (error.message.includes('timeout') || error.message.includes('timed out')) {
      return "I couldn't reach the engine. I can still write the script right now."
    }

    // Network errors
    if (
      error.message.includes('network') ||
      error.message.includes('ECONN') ||
      error.message.includes('ENOTFOUND')
    ) {
      return "I couldn't reach the engine. I can still write the script right now."
    }

    // Rate limit errors
    if (error.message.includes('rate limit') || error.message.includes('429')) {
      return "I'm handling a lot right now. Give me a moment and try again."
    }

    // Generic errors
    return "I couldn't reach the engine. I can still write the script right now."
  }

  return "I couldn't reach the engine. I can still write the script right now."
}

/**
 * Safe fallback response for THINK mode
 */
export function getSafeFallbackResponse(message: string): string {
  return `I'm handling this. The system is temporarily unavailable. Please try again in a moment.`
}
