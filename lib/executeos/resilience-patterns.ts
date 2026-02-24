/**
 * PHASE 9: Resilience Patterns
 * 
 * Bulkhead, graceful degradation, and other resilience patterns
 */

import { createClient } from '@/lib/supabase/server'
import { recordMetric, recordLog } from './production-observability'

export interface BulkheadConfig {
  maxConcurrency: number
  maxQueueSize: number
  timeout: number
}

export interface CircuitBreakerState {
  state: 'closed' | 'open' | 'half-open'
  failureCount: number
  lastFailureTime?: string
  openedAt?: string
  halfOpenAttempts: number
}

/**
 * Bulkhead pattern - limit concurrent operations per service
 */
export class Bulkhead {
  private activeOperations = new Map<string, number>()
  private queues = new Map<string, Array<() => Promise<any>>>()

  constructor(private config: BulkheadConfig) {}

  async execute<T>(
    service: string,
    operation: () => Promise<T>
  ): Promise<T> {
    const active = this.activeOperations.get(service) || 0

    // If at capacity, queue the operation
    if (active >= this.config.maxConcurrency) {
      return this.queueOperation(service, operation)
    }

    // Execute immediately
    this.activeOperations.set(service, active + 1)

    try {
      const result = await Promise.race([
        operation(),
        this.createTimeout(this.config.timeout),
      ])
      return result as T
    } finally {
      const current = this.activeOperations.get(service) || 0
      this.activeOperations.set(service, Math.max(0, current - 1))
      this.processQueue(service)
    }
  }

  private async queueOperation<T>(
    service: string,
    operation: () => Promise<T>
  ): Promise<T> {
    const queue = this.queues.get(service) || []
    if (queue.length >= this.config.maxQueueSize) {
      throw new Error(`Bulkhead queue full for service: ${service}`)
    }

    return new Promise<T>((resolve, reject) => {
      queue.push(async () => {
        try {
          const result = await this.execute(service, operation)
          resolve(result)
        } catch (error) {
          reject(error)
        }
      })
      this.processQueue(service)
    })
  }

  private async processQueue(service: string): Promise<void> {
    const queue = this.queues.get(service) || []
    const active = this.activeOperations.get(service) || 0

    if (queue.length > 0 && active < this.config.maxConcurrency) {
      const operation = queue.shift()
      if (operation) {
        // Operation will execute and call processQueue again
        operation().catch(() => {
          // Error already handled in queueOperation
        })
      }
    }
  }

  private createTimeout(ms: number): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Operation timeout')), ms)
    })
  }
}

/**
 * Circuit breaker pattern
 */
export class CircuitBreaker {
  private states = new Map<string, CircuitBreakerState>()

  constructor(
    private service: string,
    private operation: string,
    private config: {
      failureThreshold: number
      successThreshold: number
      timeout: number
    }
  ) {
    this.states.set(`${service}:${operation}`, {
      state: 'closed',
      failureCount: 0,
      halfOpenAttempts: 0,
    })
  }

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    const state = this.getState()

    if (state.state === 'open') {
      // Check if timeout has passed
      if (state.openedAt) {
        const openedAt = new Date(state.openedAt).getTime()
        const now = Date.now()
        if (now - openedAt >= this.config.timeout) {
          // Transition to half-open
          this.setState({ ...state, state: 'half-open', halfOpenAttempts: 0 })
          return this.execute(operation)
        }
      }
      throw new Error(`Circuit breaker open for ${this.service}:${this.operation}`)
    }

    try {
      const result = await operation()
      this.recordSuccess()
      return result
    } catch (error) {
      this.recordFailure()
      throw error
    }
  }

  private getState(): CircuitBreakerState {
    const key = `${this.service}:${this.operation}`
    return (
      this.states.get(key) || {
        state: 'closed',
        failureCount: 0,
        halfOpenAttempts: 0,
      }
    )
  }

  private setState(state: CircuitBreakerState): void {
    const key = `${this.service}:${this.operation}`
    this.states.set(key, state)
  }

  private recordSuccess(): void {
    const state = this.getState()

    if (state.state === 'half-open') {
      // Success in half-open - transition to closed
      if (state.halfOpenAttempts >= this.config.successThreshold) {
        this.setState({
          state: 'closed',
          failureCount: 0,
          halfOpenAttempts: 0,
        })
      } else {
        this.setState({
          ...state,
          halfOpenAttempts: state.halfOpenAttempts + 1,
        })
      }
    } else {
      // Reset failure count on success
      this.setState({
        ...state,
        failureCount: 0,
      })
    }
  }

  private recordFailure(): void {
    const state = this.getState()
    const newFailureCount = state.failureCount + 1

    if (state.state === 'half-open') {
      // Failure in half-open - transition back to open
      this.setState({
        state: 'open',
        failureCount: newFailureCount,
        openedAt: new Date().toISOString(),
        halfOpenAttempts: 0,
      })
    } else if (newFailureCount >= this.config.failureThreshold) {
      // Too many failures - open circuit
      this.setState({
        state: 'open',
        failureCount: newFailureCount,
        openedAt: new Date().toISOString(),
        halfOpenAttempts: 0,
      })

      // Record circuit breaker event
      recordLog({
        level: 'warn',
        message: `Circuit breaker opened for ${this.service}:${this.operation}`,
        service: this.service,
        fields: {
          operation: this.operation,
          failureCount: newFailureCount,
        },
      })
    } else {
      // Increment failure count
      this.setState({
        ...state,
        failureCount: newFailureCount,
      })
    }
  }
}

/**
 * Graceful degradation - fallback to simpler operations
 */
export async function withGracefulDegradation<T>(
  primary: () => Promise<T>,
  fallback: () => Promise<T>,
  context: { service: string; operation: string }
): Promise<T> {
  try {
    return await primary()
  } catch (error: any) {
    await recordLog({
      level: 'warn',
      message: `Degrading ${context.operation} to fallback`,
      service: context.service,
      fields: {
        operation: context.operation,
        error: error.message,
      },
    })

    await recordMetric({
      name: 'degradation.total',
      value: 1,
      unit: 'count',
      tags: {
        service: context.service,
        operation: context.operation,
      },
    })

    return await fallback()
  }
}

/**
 * Timeout wrapper with fallback
 */
export async function withTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
  fallback?: () => Promise<T>
): Promise<T> {
  return Promise.race([
    operation(),
    new Promise<T>((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Operation timed out after ${timeoutMs}ms`))
      }, timeoutMs)
    }),
  ]).catch(async (error) => {
    if (fallback) {
      return await fallback()
    }
    throw error
  })
}

/**
 * Retry with exponential backoff
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  config: {
    maxRetries: number
    baseDelay: number
    maxDelay: number
    retryable?: (error: Error) => boolean
  }
): Promise<T> {
  let lastError: Error

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    try {
      return await operation()
    } catch (error: any) {
      lastError = error

      // Check if error is retryable
      if (config.retryable && !config.retryable(error)) {
        throw error
      }

      // Don't retry on last attempt
      if (attempt === config.maxRetries) {
        break
      }

      // Calculate delay with exponential backoff
      const delay = Math.min(
        config.baseDelay * Math.pow(2, attempt),
        config.maxDelay
      )
      const jitter = delay * 0.3 * Math.random()
      await new Promise(resolve => setTimeout(resolve, delay + jitter))
    }
  }

  throw lastError!
}

/**
 * Get bulkhead instance for a service
 */
const bulkheads = new Map<string, Bulkhead>()

export function getBulkhead(service: string, config?: BulkheadConfig): Bulkhead {
  if (!bulkheads.has(service)) {
    bulkheads.set(
      service,
      new Bulkhead(
        config || {
          maxConcurrency: 10,
          maxQueueSize: 100,
          timeout: 30000,
        }
      )
    )
  }
  return bulkheads.get(service)!
}

/**
 * Get circuit breaker for a service/operation
 */
const circuitBreakers = new Map<string, CircuitBreaker>()

export function getCircuitBreaker(
  service: string,
  operation: string,
  config?: {
    failureThreshold: number
    successThreshold: number
    timeout: number
  }
): CircuitBreaker {
  const key = `${service}:${operation}`
  if (!circuitBreakers.has(key)) {
    circuitBreakers.set(
      key,
      new CircuitBreaker(service, operation, config || {
        failureThreshold: 5,
        successThreshold: 2,
        timeout: 60000,
      })
    )
  }
  return circuitBreakers.get(key)!
}
