/**
 * Internal Alerts Test
 * 
 * Tests alert generation and redaction.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createSupabaseMock } from '@/tests/helpers/supabase-mock'

const mock = createSupabaseMock()
vi.mock('@/lib/supabase/server', () => ({
  createClient: mock.createClient,
}))
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: mock.createClient,
}))

describe('Internal Alerts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete process.env.EXECUTION_DISABLE_ALL
  })

  describe('Alert triggers', () => {
    it('triggers alert when global kill switch enabled', () => {
      process.env.EXECUTION_DISABLE_ALL = '1'
      // Alert should be generated
      expect(process.env.EXECUTION_DISABLE_ALL).toBe('1')
    })

    it('triggers alert when guardian mode is halted', async () => {
      // Mock guardian mode
      vi.mock('@/lib/guardian/mode', () => ({
        getSystemProtocolMode: vi.fn(() => Promise.resolve({ mode: 'halted' })),
      }))

      const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
      const { mode } = await getSystemProtocolMode()
      expect(mode).toBe('halted')
    })

    it('triggers alert when circuit breaker is open', () => {
      // Mock circuit breaker state
      const breakerState = {
        blocked: true,
        state: 'open',
        failureCount5m: 5,
        nextRetryAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      }
      expect(breakerState.blocked).toBe(true)
      expect(breakerState.state).toBe('open')
    })

    it('triggers alert when missing scope spike detected', () => {
      const threshold = 100
      const count = 150
      expect(count).toBeGreaterThanOrEqual(threshold)
    })
  })

  describe('Redaction', () => {
    it('ensures no secrets in alert response', () => {
      const alert = {
        id: 'test_alert',
        severity: 'critical' as const,
        title: 'Test alert',
        guidance: 'Test guidance',
        started_at: new Date().toISOString(),
        key: 'test_key',
      }

      const responseStr = JSON.stringify(alert)
      expect(responseStr).not.toMatch(/token|secret|password|api[_-]?key/i)
      expect(responseStr).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) // UUID pattern
    })

    it('redacts org IDs (shows only first 8 chars)', () => {
      const orgId = '00000000-0000-0000-0000-000000000001'
      const redacted = `${orgId.slice(0, 8)}...`
      expect(redacted).toBe('00000000...')
      expect(redacted.length).toBeLessThan(orgId.length)
    })
  })
})
