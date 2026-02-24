import { describe, it, expect, vi, beforeEach } from 'vitest'
import { withRetry, isRateLimitError } from '@/lib/reliability/rate-limit'

describe('Rate Limiting', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('withRetry', () => {
    it('should succeed on first attempt', async () => {
      const fn = vi.fn().mockResolvedValue('success')
      const result = await withRetry(fn)
      expect(result).toBe('success')
      expect(fn).toHaveBeenCalledTimes(1)
    })

    it('should retry on rate limit error', async () => {
      const fn = vi.fn()
        .mockRejectedValueOnce({ code: 429 })
        .mockResolvedValueOnce('success')

      const result = await withRetry(fn, { maxRetries: 3, initialDelayMs: 10 })
      expect(result).toBe('success')
      expect(fn).toHaveBeenCalledTimes(2)
    })

    it('should not retry on 404 errors', async () => {
      const fn = vi.fn().mockRejectedValue({ code: 404 })
      await expect(withRetry(fn)).rejects.toEqual({ code: 404 })
      expect(fn).toHaveBeenCalledTimes(1)
    })

    it('should not retry on 401 errors', async () => {
      const fn = vi.fn().mockRejectedValue({ code: 401 })
      await expect(withRetry(fn)).rejects.toEqual({ code: 401 })
      expect(fn).toHaveBeenCalledTimes(1)
    })

    it('should use exponential backoff', async () => {
      const startTime = Date.now()
      const fn = vi.fn()
        .mockRejectedValueOnce({ code: 429 })
        .mockRejectedValueOnce({ code: 429 })
        .mockResolvedValueOnce('success')

      await withRetry(fn, { maxRetries: 3, initialDelayMs: 50, backoffMultiplier: 2 })
      const elapsed = Date.now() - startTime

      // Should have waited ~50ms + ~100ms = ~150ms (with some tolerance)
      expect(elapsed).toBeGreaterThan(140)
      expect(elapsed).toBeLessThan(200)
      expect(fn).toHaveBeenCalledTimes(3)
    })

    it('should respect max retries', async () => {
      const fn = vi.fn().mockRejectedValue({ code: 429 })
      await expect(withRetry(fn, { maxRetries: 2, initialDelayMs: 10 }))
        .rejects.toEqual({ code: 429 })
      expect(fn).toHaveBeenCalledTimes(3) // Initial + 2 retries
    })
  })

  describe('isRateLimitError', () => {
    it('should detect rate limit by code', () => {
      expect(isRateLimitError({ code: 429 })).toBe(true)
    })

    it('should detect rate limit by status', () => {
      expect(isRateLimitError({ status: 429 })).toBe(true)
    })

    it('should detect rate limit by response status', () => {
      expect(isRateLimitError({ response: { status: 429 } })).toBe(true)
    })

    it('should detect rate limit by message', () => {
      expect(isRateLimitError({ message: 'Rate limit exceeded' })).toBe(true)
    })

    it('should detect rate limit by error reason', () => {
      expect(isRateLimitError({ errors: [{ reason: 'rateLimitExceeded' }] })).toBe(true)
    })

    it('should return false for non-rate-limit errors', () => {
      expect(isRateLimitError({ code: 500 })).toBe(false)
      expect(isRateLimitError({ message: 'Server error' })).toBe(false)
      expect(isRateLimitError(null)).toBe(false)
    })
  })
})
