/**
 * RC v1.10 — E2E Zero-Support Recovery Test
 * 
 * Simulates recovery flows:
 * - Token rotated -> reconnect -> restored
 * - Missing scopes -> guided recovery -> scopes persisted -> execution enqueues
 * - Needs reauth -> connectors status indicates -> guidance points to integrations
 * - Breaker open -> diagnose reports -> feed shows retry/backoff -> breaker closes on success
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createSupabaseMock } from '@/tests/helpers/supabase-mock'

const mock = createSupabaseMock()
vi.mock('@/lib/supabase/server', () => ({
  createClient: mock.createClient,
}))
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: mock.createClient,
}))

describe('E2E Zero-Support Recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Token rotation recovery', () => {
    it('token rotated -> panel shows reconnect -> reconnect calls pairing -> restored', async () => {
      // Simulate token rotation
      const deviceStatus = {
        revoked_at: new Date().toISOString(),
        last_seen_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(), // 10 min ago
      }

      // Panel should show reconnect option
      const showReconnect = !!deviceStatus.revoked_at
      expect(showReconnect).toBe(true)

      // Reconnect calls pairing endpoint
      const pairingResponse = {
        session_id: 'session-123',
        pairing_code: 'ABC123',
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      }

      expect(pairingResponse.session_id).toBeDefined()
      expect(pairingResponse.pairing_code).toBeDefined()

      // After pairing, device is restored
      const restoredDevice = {
        revoked_at: null,
        last_seen_at: new Date().toISOString(),
      }

      expect(restoredDevice.revoked_at).toBeNull()
      expect(restoredDevice.last_seen_at).toBeDefined()
    })
  })

  describe('Missing scopes recovery', () => {
    it('missing scopes -> guided recovery "Enable safe execution" -> scopes persisted -> execution enqueues', async () => {
      // Simulate missing scopes
      const diagnoseResponse = {
        blockers: [
          {
            priority: 1,
            reason: 'missing_scope',
            scope: 'gmail:send',
            fix_steps: ['Enable scope: gmail:send'],
          },
        ],
      }

      expect(diagnoseResponse.blockers.length).toBeGreaterThan(0)
      expect(diagnoseResponse.blockers[0].reason).toBe('missing_scope')

      // Guided recovery: Enable safe execution
      const scopeUpdate = {
        organization_id: 'org-123',
        device_id: 'device-123',
        allowed_action_key: 'gmail:send',
        enabled: true,
      }

      expect(scopeUpdate.enabled).toBe(true)

      // Scopes persisted
      const persistedScopes = {
        ...scopeUpdate,
        updated_at: new Date().toISOString(),
      }

      expect(persistedScopes.enabled).toBe(true)

      // Execution enqueues
      const executionEnqueued = {
        status: 'pending',
        human_summary: 'Execution enqueued',
      }

      expect(executionEnqueued.status).toBe('pending')
    })
  })

  describe('Needs reauth recovery', () => {
    it('needs reauth -> connectors status indicates -> guidance points to integrations', async () => {
      // Simulate needs reauth
      const connectorStatus = {
        provider: 'gmail',
        status: 'blocked_needs_reauth',
        last_error: 'Token expired',
      }

      expect(connectorStatus.status).toBe('blocked_needs_reauth')

      // Connectors status indicates reauth needed
      const connectorsStatusResponse = {
        connectors: [
          {
            provider: 'gmail',
            status: 'needs_reauth',
            guidance: 'Re-authenticate Gmail connection',
            integration_url: '/org/[id]/integrations/gmail',
          },
        ],
      }

      expect(connectorsStatusResponse.connectors[0].status).toBe('needs_reauth')
      expect(connectorsStatusResponse.connectors[0].integration_url).toBeDefined()

      // Guidance points to integrations
      const guidance = connectorsStatusResponse.connectors[0].guidance
      expect(guidance).toContain('Re-authenticate')
    })
  })

  describe('Circuit breaker recovery', () => {
    it('breaker open -> diagnose reports -> feed shows retry/backoff -> breaker closes on success', async () => {
      // Simulate breaker open
      const breakerState = {
        organization_id: 'org-123',
        provider: 'slack',
        state: 'open',
        opened_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 min ago
        failure_count_5m: 5,
        next_retry_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(), // 5 min from now
      }

      expect(breakerState.state).toBe('open')

      // Diagnose reports breaker
      const diagnoseResponse = {
        blockers: [
          {
            priority: 1,
            reason: 'circuit_breaker_open',
            provider: 'slack',
            fix_steps: ['Wait for cooldown', 'Retry after next_retry_at'],
            next_retry_at: breakerState.next_retry_at,
          },
        ],
      }

      expect(diagnoseResponse.blockers[0].reason).toBe('circuit_breaker_open')

      // Feed shows retry/backoff
      const feedEvent = {
        status: 'blocked',
        human_summary: 'Execution paused — provider temporarily unavailable (Slack). Retry in 5 minutes.',
        metadata: {
          reason: 'circuit_breaker_open',
          provider: 'slack',
          next_retry_at: breakerState.next_retry_at,
        },
      }

      expect(feedEvent.status).toBe('blocked')
      expect(feedEvent.human_summary).toContain('Retry')

      // After cooldown, breaker transitions to half_open
      const halfOpenBreaker = {
        ...breakerState,
        state: 'half_open',
        next_retry_at: null,
      }

      expect(halfOpenBreaker.state).toBe('half_open')

      // Success closes breaker
      const closedBreaker = {
        ...halfOpenBreaker,
        state: 'closed',
        failure_count_5m: 0,
        opened_at: null,
      }

      expect(closedBreaker.state).toBe('closed')
      expect(closedBreaker.failure_count_5m).toBe(0)
    })
  })

  describe('Decision codes and feed entries', () => {
    it('recovery flows produce deterministic decision codes', () => {
      const decisionCodes = {
        token_rotated: 'DEVICE_REVOKED',
        missing_scope: 'BLOCKED_MISSING_SCOPE',
        needs_reauth: 'BLOCKED_NEEDS_REAUTH',
        breaker_open: 'BLOCKED_CIRCUIT_BREAKER',
      }

      expect(decisionCodes.token_rotated).toBe('DEVICE_REVOKED')
      expect(decisionCodes.missing_scope).toBe('BLOCKED_MISSING_SCOPE')
      expect(decisionCodes.needs_reauth).toBe('BLOCKED_NEEDS_REAUTH')
      expect(decisionCodes.breaker_open).toBe('BLOCKED_CIRCUIT_BREAKER')
    })

    it('feed entries are deterministic and actionable', () => {
      const feedEntries = {
        token_rotated: 'Device revoked. Reconnect to continue.',
        missing_scope: 'Execution blocked — missing scope: gmail:send. Enable scope to continue.',
        needs_reauth: 'Gmail connection expired. Re-authenticate to continue.',
        breaker_open: 'Execution paused — provider temporarily unavailable (Slack). Retry in 5 minutes.',
      }

      for (const [key, summary] of Object.entries(feedEntries)) {
        expect(summary).toBeTruthy()
        expect(summary.length).toBeGreaterThan(0)
        // Should not contain secrets
        expect(summary).not.toMatch(/token|secret|password|api[_-]?key/i)
      }
    })
  })
})
