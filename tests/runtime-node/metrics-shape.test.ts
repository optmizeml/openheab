/**
 * Runtime Node Metrics Shape Test
 */

import { describe, it, expect } from 'vitest'

describe('Runtime Node Metrics Shape', () => {
  it('metrics include required fields', () => {
    const metrics = {
      queued_count: 0,
      running_count: 0,
      successes_7d: 10,
      fails_7d: 2,
      last_run_at: new Date().toISOString(),
      executor_status: 'ready',
    }

    expect(metrics.queued_count).toBeGreaterThanOrEqual(0)
    expect(metrics.running_count).toBeGreaterThanOrEqual(0)
    expect(metrics.successes_7d).toBeGreaterThanOrEqual(0)
    expect(metrics.fails_7d).toBeGreaterThanOrEqual(0)
    expect(metrics.last_run_at).toBeDefined()
    expect(['ready', 'busy', 'error']).toContain(metrics.executor_status)
  })

  it('metrics have correct types', () => {
    const metrics = {
      queued_count: 0,
      running_count: 0,
      successes_7d: 10,
      fails_7d: 2,
      last_run_at: new Date().toISOString(),
      executor_status: 'ready',
    }

    expect(typeof metrics.queued_count).toBe('number')
    expect(typeof metrics.running_count).toBe('number')
    expect(typeof metrics.successes_7d).toBe('number')
    expect(typeof metrics.fails_7d).toBe('number')
    expect(typeof metrics.last_run_at).toBe('string')
    expect(typeof metrics.executor_status).toBe('string')
  })

  it('last_run_at is valid ISO timestamp', () => {
    const metrics = {
      last_run_at: new Date().toISOString(),
    }

    const date = new Date(metrics.last_run_at)
    expect(date.getTime()).toBeGreaterThan(0)
    expect(date.toISOString()).toBe(metrics.last_run_at)
  })
})
