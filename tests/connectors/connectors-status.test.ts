/**
 * ZERO-TOUCH CONNECTORS — Status API returns safe shape and never includes secrets
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))
vi.mock('@/lib/execution-connectors/auth-helpers', () => ({
  requireOrgMembership: vi.fn().mockResolvedValue({ userId: 'u1', organizationId: 'org-1' }),
  errorResponse: (msg: string, status: number) => ({ json: () => ({ error: msg }), status }),
}))

const { createClient } = await import('@/lib/supabase/server')

describe('Connectors status API', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'org_connections') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: 'conn-1',
                      system_name: 'jira',
                      auth_type: 'oauth',
                      status: 'active',
                      scopes_json: ['read', 'write'],
                      metadata: { token_type: 'Bearer', expires_in: 3600 },
                      created_at: '2025-01-01T00:00:00Z',
                      updated_at: '2025-01-01T00:00:00Z',
                      last_used_at: null,
                      last_test_at: '2025-01-02T00:00:00Z',
                      last_error_code: null,
                    },
                  ],
                }),
              }),
            }),
          }
        }
        if (table === 'connector_events') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue({
                    data: [
                      { id: 'e1', connection_id: 'conn-1', event_type: 'oauth_callback', detail_json: {}, created_at: '2025-01-01T00:00:00Z' },
                    ],
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'connector_execution_queue') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockReturnValue({
                in: vi.fn().mockReturnValue({
                  gte: vi.fn().mockResolvedValue({ data: [] }),
                }),
              }),
            }),
          }
        }
        if (table === 'proof_publications') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                in: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    gte: vi.fn().mockResolvedValue({ data: [] }),
                  }),
                }),
              }),
            }),
          }
        }
        return {}
      }),
    } as any)
  })

  it('status response shape has no secret fields', async () => {
    const mod = await import('@/app/api/connectors/status/route')
    const res = await mod.GET({ nextUrl: { searchParams: new URLSearchParams({ org: 'org-1' }) } } as any)
    const body = await res.json()
    expect(body.connections).toBeDefined()
    expect(Array.isArray(body.connections)).toBe(true)
    const conn = body.connections[0]
    expect(conn).toBeDefined()
    expect(conn.provider).toBe('jira')
    expect(conn.status).toBe('active')
    expect(conn.actionableStatus).toBeDefined()
    expect(conn.lastTestAt).toBeDefined()
    expect(conn.lastErrorCode).toBeDefined()
    expect(conn.lastEventAt).toBeDefined()
    expect(conn.lastEventSnippet).toBeDefined()
    const str = JSON.stringify(conn)
    expect(str).not.toMatch(/access_token|refresh_token|client_secret|password|api_key/i)
  })

  it('connections list includes actionableStatus only as ok/needs_reauth/revoked/error', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'org_connections') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    { id: 'c1', system_name: 'slack', auth_type: 'oauth', status: 'revoked', scopes_json: [], metadata: {}, created_at: '', updated_at: '', last_used_at: null, last_test_at: null, last_error_code: null },
                  ],
                }),
              }),
            }),
          }
        }
        if (table === 'connector_events') {
          return { select: vi.fn().mockReturnValue({ in: vi.fn().mockReturnValue({ order: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: [] }) }) }) }) }
        }
        if (table === 'connector_execution_queue') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockReturnValue({
                in: vi.fn().mockReturnValue({
                  gte: vi.fn().mockResolvedValue({ data: [] }),
                }),
              }),
            }),
          }
        }
        if (table === 'proof_publications') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                in: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    gte: vi.fn().mockResolvedValue({ data: [] }),
                  }),
                }),
              }),
            }),
          }
        }
        return {}
      }),
    } as any)

    const mod = await import('@/app/api/connectors/status/route')
    const res = await mod.GET({ nextUrl: { searchParams: new URLSearchParams({ org: 'org-1' }) } } as any)
    const body = await res.json()
    const conn = body.connections[0]
    expect(['ok', 'needs_reauth', 'revoked', 'error']).toContain(conn.actionableStatus)
    expect(conn.actionableStatus).toBe('revoked')
  })
})
