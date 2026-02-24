/**
 * V13.10 — Stream wiring: events update UI text without exposing ids/forbidden keys.
 * Uses a small adapter for event payloads (no real EventSource in test).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const FORBIDDEN_KEYS = ['org_id', 'organization_id', 'approval_id', 'execution_event_id', 'id']

function sanitizeMessage(data: Record<string, unknown>): string {
  const status = typeof data.status === 'string' ? data.status : ''
  const event = typeof data.event === 'string' ? data.event : ''
  if (event === 'blocked' && typeof data.reason === 'string') return data.reason
  if (status === 'connected') return 'Connected'
  if (event === 'executing') return 'Working…'
  if (event === 'completed') return 'Done'
  if (event === 'awaiting_approval') return 'Waiting for your go-ahead'
  return status || event || 'Updated'
}

function stripForbiddenKeys(data: Record<string, unknown>): Record<string, unknown> {
  const out = { ...data }
  FORBIDDEN_KEYS.forEach((k) => {
    if (k in out) delete out[k]
  })
  return out
}

describe('jarvis-v13_10 stream wiring', () => {
  describe('event adapter: receiving events updates display text', () => {
    it('executing event yields Working… when event is sole signal', () => {
      const data = { event: 'executing', ts: new Date().toISOString() }
      expect(sanitizeMessage(data)).toBe('Working…')
    })

    it('connected status yields Connected', () => {
      const data = { event: 'executing', status: 'connected', ts: new Date().toISOString() }
      expect(sanitizeMessage(data)).toBe('Connected')
    })

    it('completed event yields Done', () => {
      const data = { event: 'completed', ts: new Date().toISOString() }
      expect(sanitizeMessage(data)).toBe('Done')
    })

    it('blocked event with reason yields reason only', () => {
      const data = { event: 'blocked', reason: 'Paused by protocol safety.', approval_id: 'secret-123' }
      const stripped = stripForbiddenKeys(data)
      expect(sanitizeMessage(stripped)).toBe('Paused by protocol safety.')
      expect(stripped).not.toHaveProperty('approval_id')
    })

    it('awaiting_approval yields calm copy', () => {
      const data = { event: 'awaiting_approval' }
      expect(sanitizeMessage(data)).toBe('Waiting for your go-ahead')
    })
  })

  describe('no ids or forbidden keys in output', () => {
    it('message string never contains org_id', () => {
      const data = { event: 'blocked', reason: 'Need approval', organization_id: 'org-1' }
      const stripped = stripForbiddenKeys(data)
      const msg = sanitizeMessage(stripped)
      expect(msg).not.toContain('org_id')
      expect(msg).not.toContain('org-1')
    })

    it('message string never contains approval_id or execution_event_id', () => {
      const data = {
        event: 'blocked',
        reason: 'Paused.',
        approval_id: 'ap-1',
        execution_event_id: 'ev-1',
      }
      const stripped = stripForbiddenKeys(data)
      const msg = sanitizeMessage(stripped)
      expect(msg).not.toContain('ap-1')
      expect(msg).not.toContain('ev-1')
      expect(msg).not.toContain('approval_id')
      expect(msg).not.toContain('execution_event_id')
    })

    it('stripped payload has no forbidden keys', () => {
      const data = {
        event: 'completed',
        org_id: 'x',
        organization_id: 'y',
        approval_id: 'z',
        execution_event_id: 'e',
        id: 'i',
      }
      const stripped = stripForbiddenKeys(data)
      FORBIDDEN_KEYS.forEach((k) => expect(stripped).not.toHaveProperty(k))
    })
  })

  describe('EventSource abstraction', () => {
    it('simulated SSE data line parses to safe payload', () => {
      const payload = { event: 'completed', ts: new Date().toISOString() }
      const line = `data: ${JSON.stringify(payload)}`
      const parsed = JSON.parse(line.replace('data: ', '')) as Record<string, unknown>
      const msg = sanitizeMessage(parsed)
      expect(msg).toBe('Done')
    })
  })
})
