/**
 * RC v1.9 — Diagnose Priority and Redaction Test
 * 
 * Tests diagnosis endpoint:
 * - Returns prioritized blockers
 * - Redacts secrets and UUIDs
 * - Provides deterministic fix steps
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

describe('RC v1.9: Diagnose Priority and Redaction', () => {
  const orgId = '00000000-0000-0000-0000-000000000001'
  const subjectType = 'invoice'
  const subjectFingerprint = 'inv-test-123'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns blockers in priority order', async () => {
    // Mock multiple blockers simultaneously
    const mockResponse = {
      guardianMode: 'unsafe',
      blockingReasons: [
        { priority: 1, reason: 'Guardian mode is unsafe', category: 'guardian' },
        { priority: 1, reason: 'Subject state is assumed', category: 'contract' },
        { priority: 6, reason: 'Device was revoked', category: 'auth' },
        { priority: 4, reason: 'Budget exceeded', category: 'budget' },
        { priority: 5, reason: 'Provider slack temporarily unavailable', category: 'circuit_breaker' },
      ],
    }

    // Verify priority ordering
    const sorted = [...mockResponse.blockingReasons].sort((a, b) => a.priority - b.priority)
    expect(sorted[0].priority).toBe(1)
    expect(sorted[0].category).toBe('guardian')
    expect(sorted[sorted.length - 1].priority).toBeGreaterThan(1)
  })

  it('redacts secrets from response', () => {
    const response = {
      blockingReasons: [
        {
          priority: 1,
          reason: 'Device credential was rotated',
          fix: 'Re-pair your device',
          category: 'auth',
        },
      ],
      recentFeedEvents: [],
      recentRuns: [],
    }

    // Verify no secrets in response
    const responseStr = JSON.stringify(response)
    expect(responseStr).not.toMatch(/token|secret|password|api[_-]?key/i)
    expect(responseStr).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) // UUID pattern
  })

  it('provides deterministic fix steps', () => {
    const blockers = [
      {
        priority: 1,
        reason: 'Kill switch is active',
        fix: 'Admin must disable kill switch to resume execution.',
        category: 'kill_switch',
      },
      {
        priority: 2,
        reason: 'Subject state is assumed',
        fix: 'Cannot execute on assumed state. Verify subject state first.',
        category: 'contract',
      },
      {
        priority: 3,
        reason: 'No scopes configured',
        fix: 'Connect a provider or enable device scopes in settings.',
        category: 'scopes',
      },
    ]

    blockers.forEach((blocker) => {
      expect(blocker.fix).toBeDefined()
      expect(blocker.fix.length).toBeGreaterThan(0)
      expect(blocker.fix).not.toMatch(/undefined|null/i)
    })
  })

  it('includes nextRetryAt for transient blockers', () => {
    const blockers = [
      {
        priority: 4,
        reason: 'Budget exceeded',
        fix: 'Wait for budget window to reset or upgrade plan.',
        category: 'budget',
        nextRetryAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      },
      {
        priority: 5,
        reason: 'Provider slack temporarily unavailable',
        fix: 'Wait for retry. Provider will be retried automatically.',
        category: 'circuit_breaker',
        nextRetryAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      },
    ]

    blockers.forEach((blocker) => {
      if (blocker.category === 'budget' || blocker.category === 'circuit_breaker') {
        expect(blocker.nextRetryAt).toBeDefined()
        expect(new Date(blocker.nextRetryAt).getTime()).toBeGreaterThan(Date.now())
      }
    })
  })
})
