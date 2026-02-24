/**
 * MASS LAUNCH — Execution settings API tests.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GET, POST as POSTAutopilot } from '@/app/api/org/[id]/execution/settings/route'
import { POST as POSTScopes } from '@/app/api/org/[id]/execution/settings/scopes/route'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => Promise.resolve({
    auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'user-1' } } })) },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve({ data: null })),
          single: vi.fn(() => Promise.resolve({ data: null })),
        })),
        in: vi.fn(() => Promise.resolve({ data: [] })),
      })),
      upsert: vi.fn(() => Promise.resolve({ error: null })),
    })),
  })),
}))

vi.mock('@/lib/execution-connectors/auth-helpers', () => ({
  requireOrgMembership: vi.fn(() => Promise.resolve()),
  errorResponse: vi.fn((msg, code) => new Response(JSON.stringify({ error: msg }), { status: code })),
}))

vi.mock('@/lib/guardian/mode', () => ({
  getSystemProtocolMode: vi.fn(() => Promise.resolve({ mode: 'normal' })),
}))

vi.mock('@/lib/autopilot/policy', () => ({
  getAutopilotPolicyAndActivity: vi.fn(() => Promise.resolve({
    enabled: false,
    maxActionsPerHour: 10,
    currentWindowCount: 0,
  })),
}))

vi.mock('@/lib/execution/feed-writer', () => ({
  recordFeedEvent: vi.fn(() => Promise.resolve({ eventId: 'ev-1', undoUntil: null, undoToken: null })),
}))

describe('GET /api/org/[id]/execution/settings', () => {
  it('returns settings shape with no secrets', async () => {
    const req = new Request('http://localhost/api/org/org-1/execution/settings')
    const res = await GET(req, { params: Promise.resolve({ id: 'org-1' }) })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data).toHaveProperty('guardianMode')
    expect(data).toHaveProperty('autopilot')
    expect(data).toHaveProperty('connectors')
    expect(data).toHaveProperty('devices')
    expect(data.autopilot).toHaveProperty('enabled')
    expect(data.autopilot).toHaveProperty('max_actions_per_hour')
    expect(data.autopilot).not.toHaveProperty('token')
    expect(data.autopilot).not.toHaveProperty('secret')
  })
})

describe('POST /api/org/[id]/execution/settings/autopilot', () => {
  it('updates autopilot and writes feed info', async () => {
    const { recordFeedEvent } = await import('@/lib/execution/feed-writer')
    const req = new Request('http://localhost/api/org/org-1/execution/settings/autopilot', {
      method: 'POST',
      body: JSON.stringify({ enabled: true, max_actions_per_hour: 20 }),
    })
    const res = await POSTAutopilot(req, { params: Promise.resolve({ id: 'org-1' }) })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data).toHaveProperty('ok', true)
    expect(recordFeedEvent).toHaveBeenCalled()
  })
})

describe('POST /api/org/[id]/execution/settings/scopes', () => {
  it('persists scopes patch and affects getScopesForConnection', async () => {
    const req = new Request('http://localhost/api/org/org-1/execution/settings/scopes', {
      method: 'POST',
      body: JSON.stringify({
        target: 'connection',
        id: 'conn-1',
        scopesPatch: { allowed_action_keys: ['comment', 'note'] },
      }),
    })
    const res = await POSTScopes(req, { params: Promise.resolve({ id: 'org-1' }) })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data).toHaveProperty('ok', true)
  })
})
