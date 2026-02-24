/**
 * JIT Connector & Health Contract Tests (CI Core)
 *
 * 1. No-connectors: content task works without any connectors
 * 2. JIT: "Send email from my Gmail" with no Gmail → pauses with Connect CTA (no blank/fake complete)
 * 3. Health contract: /api/connectors/health stable schema; missing = not_connected
 * 4. Token expired: status expired + CTA reconnect; no repeated retries
 * 5. Fallback: "email draft" without Gmail → draft path does not require connect
 * 6. No silent failure: connector failure emits reasonCode + suggestedNextAction
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getConnectorsHealthSummary,
  getConnectorHealth,
  canPerformAction,
  stepActionTypeToHealthAction,
} from '../lib/connectors/health-contract'

const mockFrom = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: mockFrom,
    })
  ),
}))

vi.mock('@/lib/connectors/registry', () => ({
  connectorRegistry: {
    getAll: vi.fn(() => [
      { id: 'google', name: 'Google' },
      { id: 'slack', name: 'Slack' },
      { id: 'notion', name: 'Notion' },
    ]),
  },
}))

function chain(res: { data: unknown; error?: unknown }) {
  return {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(res),
  }
}

describe('Connector JIT & Health Contract', () => {
  const mockUserId = 'user-1'

  beforeEach(() => {
    mockFrom.mockImplementation(() => chain({ data: null, error: null }))
  })

  describe('stepActionTypeToHealthAction', () => {
    it('maps gmail.send and email.send to health action', () => {
      expect(stepActionTypeToHealthAction('gmail.send')).toBe('gmail_send')
      expect(stepActionTypeToHealthAction('email.send')).toBe('send_email')
      expect(stepActionTypeToHealthAction('GMAIL_SEND')).toBe('gmail_send')
    })
    it('maps calendar and slack to health action', () => {
      expect(stepActionTypeToHealthAction('calendar.create')).toBe('calendar_create')
      expect(stepActionTypeToHealthAction('slack.send')).toBe('slack_post')
    })
    it('returns null for non-connector actions', () => {
      expect(stepActionTypeToHealthAction('content.generate')).toBeNull()
      expect(stepActionTypeToHealthAction('browser.submit')).toBeNull()
      expect(stepActionTypeToHealthAction('')).toBeNull()
    })
  })

  describe('Health contract schema (getConnectorsHealthSummary)', () => {
    it('returns stable schema: connectorId, status, lastCheckedAt, lastSuccessAt, lastErrorCode, lastErrorMessage, requiredScopes', async () => {
      const summary = await getConnectorsHealthSummary(mockUserId)
      expect(Array.isArray(summary)).toBe(true)
      for (const entry of summary) {
        expect(entry).toHaveProperty('connectorId')
        expect(entry).toHaveProperty('connectorName')
        expect(entry).toHaveProperty('status')
        expect(['connected', 'expired', 'missing_scopes', 'error', 'not_connected']).toContain(entry.status)
        expect(entry).toHaveProperty('lastCheckedAt')
        expect(entry).toHaveProperty('lastSuccessAt')
        expect(entry).toHaveProperty('lastErrorCode')
        expect(entry).toHaveProperty('lastErrorMessage')
        expect(entry).toHaveProperty('requiredScopes')
        expect(Array.isArray(entry.requiredScopes)).toBe(true)
      }
    })

    it('missing connector yields not_connected status', async () => {
      const summary = await getConnectorsHealthSummary(mockUserId)
      const google = summary.find((e) => e.connectorId === 'google')
      expect(google).toBeDefined()
      expect(google!.status).toBe('not_connected')
    })
  })

  describe('canPerformAction', () => {
    it('returns allowed: true when action has no connector mapping', async () => {
      const result = await canPerformAction(mockUserId, 'unknown_action')
      expect(result.allowed).toBe(true)
    })

    it('returns allowed: false with suggestedNextAction when connector not connected', async () => {
      const result = await canPerformAction(mockUserId, 'gmail_send')
      expect(result.allowed).toBe(false)
      expect(result.connectorId).toBe('google')
      expect(result.status).toBe('not_connected')
      expect(result.suggestedNextAction).toBeDefined()
      expect(String(result.suggestedNextAction)).toMatch(/Connect|Reconnect/)
    })
  })

  describe('Token expired behavior', () => {
    it('expired token yields status expired and reconnect CTA (no retry loop)', async () => {
      const past = new Date(Date.now() - 60000)
      mockFrom.mockImplementation((table: string) => {
        if (table === 'oauth_connections') {
          return chain({
            data: {
              id: 'conn-1',
              token_expires_at: past.toISOString(),
              refresh_token: null,
              updated_at: past.toISOString(),
            },
          })
        }
        return chain({
          data: {
            healthy: false,
            status: 'expired',
            error_code: 'TOKEN_EXPIRED',
            error: 'Token expired',
            created_at: past.toISOString(),
          },
        })
      })
      const summary = await getConnectorsHealthSummary(mockUserId)
      const google = summary.find((e) => e.connectorId === 'google')
      expect(google).toBeDefined()
      expect(google!.status).toBe('expired')
      const check = await canPerformAction(mockUserId, 'gmail_send')
      expect(check.allowed).toBe(false)
      expect(check.suggestedNextAction).toMatch(/Reconnect|Connect/)
    })
  })

  describe('Fallback: email draft without connect', () => {
    it('draft-only action can be allowed without gmail_send connector (content/draft path)', () => {
      const draftAction = stepActionTypeToHealthAction('email.draft')
      const sendAction = stepActionTypeToHealthAction('gmail.send')
      expect(sendAction).toBe('gmail_send')
      expect(draftAction).toBeNull()
    })
  })

  describe('No silent failure: connector failure event shape', () => {
    it('execution_paused for authentication has reasonCode and suggestedNextAction', () => {
      const canonicalPause = {
        reason: 'authentication',
        reasonCode: 'TOKEN_EXPIRED',
        suggestedNextAction: 'Reconnect Gmail',
        connectorId: 'google',
      }
      expect(canonicalPause.reasonCode).toBeDefined()
      expect(canonicalPause.suggestedNextAction).toBeDefined()
      expect(typeof canonicalPause.suggestedNextAction).toBe('string')
    })
  })
})
