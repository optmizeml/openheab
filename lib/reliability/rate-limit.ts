// Rate limiting and retry utilities for API calls

export interface RetryOptions {
  maxRetries?: number
  initialDelayMs?: number
  maxDelayMs?: number
  backoffMultiplier?: number
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelayMs = 1000,
    maxDelayMs = 30000,
    backoffMultiplier = 2,
  } = options

  let lastError: any
  let delay = initialDelayMs

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error: any) {
      lastError = error

      // Don't retry on non-retryable errors
      if (error.code === 404 || error.code === 400 || error.code === 401 || error.code === 403) {
        throw error
      }

      // Check if it's a rate limit error
      const isRateLimit = error.code === 429 || error.status === 429 || 
                         error.response?.status === 429 ||
                         error.message?.toLowerCase().includes('rate limit')

      if (!isRateLimit && attempt === maxRetries) {
        throw error
      }

      // If rate limited, use exponential backoff
      if (isRateLimit) {
        // Wait with exponential backoff
        await new Promise(resolve => setTimeout(resolve, Math.min(delay, maxDelayMs)))
        delay *= backoffMultiplier
      } else if (attempt < maxRetries) {
        // Transient error, wait and retry
        await new Promise(resolve => setTimeout(resolve, Math.min(delay, maxDelayMs)))
        delay *= backoffMultiplier
      }
    }
  }

  throw lastError
}

export function isRateLimitError(error: any): boolean {
  return error?.code === 429 ||
         error?.status === 429 ||
         error?.response?.status === 429 ||
         error?.message?.toLowerCase().includes('rate limit') ||
         error?.errors?.[0]?.reason === 'rateLimitExceeded'
}
