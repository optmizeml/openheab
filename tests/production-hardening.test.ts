/**
 * PHASE 9: Production Hardening Tests
 * 
 * Tests for observability, error recovery, performance monitoring, and resilience patterns
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  recordMetric,
  recordTrace,
  recordLog,
  createTraceContext,
  recordPerformanceMetric,
  recordErrorMetric,
  getMetrics,
  getTraces,
  getLogs,
  calculatePercentile,
  calculateAverage,
} from '../lib/executeos/production-observability'
import {
  determineRecoveryStrategy,
  executeRecovery,
  getRecoveryStats,
  type ErrorContext,
} from '../lib/executeos/advanced-error-recovery'
import {
  checkPerformanceThresholds,
  getActiveAlerts,
  acknowledgeAlert,
  getPerformanceDashboard,
} from '../lib/executeos/performance-monitoring'
import {
  Bulkhead,
  CircuitBreaker,
  withGracefulDegradation,
  withTimeout,
  withRetry,
  getBulkhead,
  getCircuitBreaker,
} from '../lib/executeos/resilience-patterns'

// Mock dependencies with full chain support
vi.mock('../lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports chaining .eq().order()
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain), // Supports chaining .eq().order()
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
    })),
  }
})

describe('PHASE 9: Production Hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Observability', () => {
    it('should record metrics', async () => {
      await recordMetric({
        name: 'test.metric',
        value: 100,
        unit: 'ms',
        tags: { operation: 'test' },
      })
      // Should not throw
      expect(true).toBe(true)
    })

    it('should record traces', async () => {
      await recordTrace({
        traceId: 'trace-123',
        spanId: 'span-123',
        operation: 'test-operation',
        service: 'test-service',
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        duration: 100,
        tags: {},
        logs: [],
      })
      // Should not throw
      expect(true).toBe(true)
    })

    it('should record logs', async () => {
      await recordLog({
        level: 'info',
        message: 'Test log',
        service: 'test-service',
      })
      // Should not throw
      expect(true).toBe(true)
    })

    it('should create trace context', () => {
      const context = createTraceContext('test-operation', 'test-service')
      expect(context.traceId).toBeDefined()
      expect(context.spanId).toBeDefined()
      expect(context.startSpan).toBeDefined()
    })

    it('should calculate percentile', () => {
      const metrics = [
        { name: 'test', value: 10, unit: 'ms', tags: {}, timestamp: '' },
        { name: 'test', value: 20, unit: 'ms', tags: {}, timestamp: '' },
        { name: 'test', value: 30, unit: 'ms', tags: {}, timestamp: '' },
        { name: 'test', value: 40, unit: 'ms', tags: {}, timestamp: '' },
        { name: 'test', value: 50, unit: 'ms', tags: {}, timestamp: '' },
      ]
      expect(calculatePercentile(metrics, 95)).toBe(50)
      expect(calculatePercentile(metrics, 50)).toBe(30)
    })

    it('should calculate average', () => {
      const metrics = [
        { name: 'test', value: 10, unit: 'ms', tags: {}, timestamp: '' },
        { name: 'test', value: 20, unit: 'ms', tags: {}, timestamp: '' },
        { name: 'test', value: 30, unit: 'ms', tags: {}, timestamp: '' },
      ]
      expect(calculateAverage(metrics)).toBe(20)
    })
  })

  describe('Error Recovery', () => {
    it('should determine retry strategy for network errors', async () => {
      const context: ErrorContext = {
        error: new Error('Network timeout'),
        operation: 'test-operation',
        service: 'test-service',
        retryCount: 0,
      }

      const strategy = await determineRecoveryStrategy(context)
      expect(strategy.type).toBe('retry')
      expect(strategy.action).toBe('retry_with_backoff')
    })

    it('should determine escalate strategy for auth errors', async () => {
      const context: ErrorContext = {
        error: new Error('Unauthorized'),
        operation: 'test-operation',
        service: 'test-service',
        retryCount: 0,
      }

      const strategy = await determineRecoveryStrategy(context)
      expect(strategy.type).toBe('escalate')
      expect(strategy.action).toBe('require_reconnection')
    })

    it('should determine fallback strategy after max retries', async () => {
      const context: ErrorContext = {
        error: new Error('Network timeout'),
        operation: 'test-operation',
        service: 'test-service',
        retryCount: 3,
      }

      const strategy = await determineRecoveryStrategy(context)
      expect(strategy.type).toBe('fallback')
    })

    it('should execute recovery strategy', async () => {
      const context: ErrorContext = {
        error: new Error('Network timeout'),
        operation: 'test-operation',
        service: 'test-service',
        retryCount: 0,
      }

      const strategy = await determineRecoveryStrategy(context)
      const result = await executeRecovery(context, strategy)

      expect(result.success).toBe(true)
      expect(result.strategy).toBe('retry')
    })
  })

  describe('Performance Monitoring', () => {
    it('should check performance thresholds', async () => {
      const alerts = await checkPerformanceThresholds()
      expect(Array.isArray(alerts)).toBe(true)
    })

    it('should get active alerts', async () => {
      const alerts = await getActiveAlerts()
      expect(Array.isArray(alerts)).toBe(true)
    })

    it('should acknowledge alert', async () => {
      await acknowledgeAlert('test-alert-id')
      // Should not throw
      expect(true).toBe(true)
    })

    it('should get performance dashboard', async () => {
      const dashboard = await getPerformanceDashboard(
        new Date(Date.now() - 3600 * 1000).toISOString(),
        new Date().toISOString()
      )

      expect(dashboard).toHaveProperty('operations')
      expect(dashboard).toHaveProperty('errors')
      expect(dashboard).toHaveProperty('alerts')
      expect(Array.isArray(dashboard.operations)).toBe(true)
      expect(Array.isArray(dashboard.errors)).toBe(true)
      expect(Array.isArray(dashboard.alerts)).toBe(true)
    })
  })

  describe('Resilience Patterns', () => {
    it('should execute with bulkhead', async () => {
      const bulkhead = new Bulkhead({
        maxConcurrency: 2,
        maxQueueSize: 10,
        timeout: 1000,
      })

      const operation = async () => {
        await new Promise(resolve => setTimeout(resolve, 100))
        return 'success'
      }

      const result = await bulkhead.execute('test-service', operation)
      expect(result).toBe('success')
    })

    it('should handle bulkhead timeout', async () => {
      const bulkhead = new Bulkhead({
        maxConcurrency: 1,
        maxQueueSize: 1,
        timeout: 100,
      })

      const operation = async () => {
        await new Promise(resolve => setTimeout(resolve, 1000))
        return 'success'
      }

      await expect(bulkhead.execute('test-service', operation)).rejects.toThrow('Operation timeout')
    })

    it('should execute with circuit breaker', async () => {
      const circuitBreaker = new CircuitBreaker('test-service', 'test-operation', {
        failureThreshold: 3,
        successThreshold: 1,
        timeout: 1000,
      })

      const operation = async () => 'success'

      const result = await circuitBreaker.execute(operation)
      expect(result).toBe('success')
    })

    it('should open circuit after failures', async () => {
      const circuitBreaker = new CircuitBreaker('test-service', 'test-operation', {
        failureThreshold: 2,
        successThreshold: 1,
        timeout: 1000,
      })

      const failingOperation = async () => {
        throw new Error('Test error')
      }

      // First failure
      await expect(circuitBreaker.execute(failingOperation)).rejects.toThrow()

      // Second failure - should open circuit
      await expect(circuitBreaker.execute(failingOperation)).rejects.toThrow()

      // Third attempt - circuit should be open
      await expect(circuitBreaker.execute(failingOperation)).rejects.toThrow('Circuit breaker open')
    })

    it('should degrade gracefully', async () => {
      const primary = async () => {
        throw new Error('Primary failed')
      }

      const fallback = async () => 'fallback-success'

      const result = await withGracefulDegradation(primary, fallback, {
        service: 'test-service',
        operation: 'test-operation',
      })

      expect(result).toBe('fallback-success')
    })

    it('should timeout operation', async () => {
      const operation = async () => {
        await new Promise(resolve => setTimeout(resolve, 1000))
        return 'success'
      }

      const fallback = async () => 'timeout-fallback'

      const result = await withTimeout(operation, 100, fallback)
      expect(result).toBe('timeout-fallback')
    })

    it('should retry with exponential backoff', async () => {
      let attempts = 0
      const operation = async () => {
        attempts++
        if (attempts < 3) {
          throw new Error('Retryable error')
        }
        return 'success'
      }

      const result = await withRetry(operation, {
        maxRetries: 3,
        baseDelay: 10,
        maxDelay: 100,
      })

      expect(result).toBe('success')
      expect(attempts).toBe(3)
    })

    it('should get bulkhead instance', () => {
      const bulkhead = getBulkhead('test-service')
      expect(bulkhead).toBeInstanceOf(Bulkhead)
    })

    it('should get circuit breaker instance', () => {
      const circuitBreaker = getCircuitBreaker('test-service', 'test-operation')
      expect(circuitBreaker).toBeInstanceOf(CircuitBreaker)
    })
  })

  describe('Integration', () => {
    it('should handle complete error recovery workflow', async () => {
      const context: ErrorContext = {
        error: new Error('Network timeout'),
        operation: 'test-operation',
        service: 'test-service',
        retryCount: 0,
      }

      const strategy = await determineRecoveryStrategy(context)
      const result = await executeRecovery(context, strategy)

      expect(result.success).toBe(true)
      expect(result.strategy).toBe('retry')
    })

    it('should integrate resilience patterns', async () => {
      const circuitBreaker = getCircuitBreaker('test-service', 'test-operation')
      const bulkhead = getBulkhead('test-service')

      const operation = async () => {
        return await circuitBreaker.execute(async () => 'success')
      }

      const result = await bulkhead.execute('test-service', operation)
      expect(result).toBe('success')
    })
  })
})
