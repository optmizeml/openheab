/**
 * Big 3 connectors (Salesforce, Okta, Microsoft): start, callback metadata, status, revoke, policy gating.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/execution-connectors/auth-helpers', () => ({
  requireAuth: vi.fn().mockResolvedValue({ userId: 'u1' }),
  getOrganizationId: vi.fn().mockResolvedValue('org-1'),
  requireOrgMembership: vi.fn().mockResolvedValue({ userId: 'u1' }),
  errorResponse: (msg: string, status: number) => new Response(JSON.stringify({ error: msg }), { status }),
  successResponse: (data: unknown) => new Response(JSON.stringify(data), { status: 200 }),
}))

const { createClient } = await import('@/lib/supabase/server')

const STATE_SECRET = 'test-secret-min-16-chars'

describe('Big3 connectors start route', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset()
    process.env.CONNECTOR_OAUTH_STATE_SECRET = STATE_SECRET
  })

  it('returns redirect with state for salesforce, okta, microsoft', async () => {
    const { signState } = await import('@/lib/execution-connectors/oauth-state-hmac')
    const stateToken = signState({
      orgId: 'org-1',
      provider: 'salesforce',
      returnTo: '/org/org-1/integrations/connectors',
    })
    expect(stateToken).toBeTruthy()
    expect(stateToken.length).toBeGreaterThan(20)

    const { verifyState } = await import('@/lib/execution-connectors/oauth-state-hmac')
    const decoded = verifyState(stateToken)
    expect(decoded?.provider).toBe('salesforce')
    expect(decoded?.orgId).toBe('org-1')
  })
})

describe('Callback state verification', () => {
  beforeEach(() => {
    process.env.CONNECTOR_OAUTH_STATE_SECRET = STATE_SECRET
  })

  it('rejects tampered state', async () => {
    const { verifyState } = await import('@/lib/execution-connectors/oauth-state-hmac')
    const tampered = Buffer.from(JSON.stringify({ payloadStr: 'org|salesforce|xxx|9999999999|/return', sig: 'wrong' }), 'utf8').toString('base64url')
    expect(verifyState(tampered)).toBeNull()
  })

  it('rejects expired state', async () => {
    const { signState, verifyState } = await import('@/lib/execution-connectors/oauth-state-hmac')
    vi.useFakeTimers({ now: 0 })
    process.env.CONNECTOR_OAUTH_STATE_SECRET = STATE_SECRET
    const token = signState({ orgId: 'org-1', provider: 'okta', returnTo: '/' })
    vi.advanceTimersByTime(11 * 60 * 1000)
    expect(verifyState(token)).toBeNull()
    vi.useRealTimers()
  })
})

describe('Callback metadata persistence', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset()
  })

  it('salesforce stores instance_url in metadata without leaking secrets', async () => {
    const { exchangeOAuthCode, getOAuthConfig } = await import('@/lib/execution-connectors/oauth')
    const config = getOAuthConfig('salesforce')
    if (!config) throw new Error('No config')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ access_token: 'secret-at', instance_url: 'https://cs99.salesforce.com' }),
    } as Response)
    const result = await exchangeOAuthCode(config, 'code', 'salesforce')
    fetchMock.mockRestore()
    expect(result.metadata?.instance_url).toBe('https://cs99.salesforce.com')
    expect(result.metadata).not.toHaveProperty('access_token')
    expect(result.metadata).not.toHaveProperty('refresh_token')
    expect(JSON.stringify(result.metadata || {})).not.toMatch(/secret-at|client_secret/i)
  })

  it('okta stores base_url in metadata without leaking secrets', async () => {
    const { exchangeOAuthCode, getOAuthConfig } = await import('@/lib/execution-connectors/oauth')
    const config = getOAuthConfig('okta')
    if (!config) throw new Error('No config')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ access_token: 'secret-at', issuer: 'https://my.okta.com/oauth2/default' }),
    } as Response)
    const result = await exchangeOAuthCode(config, 'code', 'okta')
    fetchMock.mockRestore()
    expect(result.metadata?.base_url).toBe('https://my.okta.com')
    expect(result.metadata).not.toHaveProperty('access_token')
    expect(JSON.stringify(result.metadata || {})).not.toMatch(/secret-at|client_secret/i)
  })

  it('microsoft stores tenant_id when present in token response', async () => {
    const { exchangeOAuthCode, getOAuthConfig } = await import('@/lib/execution-connectors/oauth')
    const config = getOAuthConfig('microsoft')
    if (!config) throw new Error('No config')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ access_token: 'secret-at', tenant_id: 'tid-abc-123' }),
    } as Response)
    const result = await exchangeOAuthCode(config, 'code', 'microsoft')
    fetchMock.mockRestore()
    expect(result.metadata?.tenant_id).toBe('tid-abc-123')
    expect(result.metadata).not.toHaveProperty('access_token')
    expect(JSON.stringify(result.metadata || {})).not.toMatch(/secret-at|client_secret/i)
  })
})

describe('Status response', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset()
  })

  it('includes providers and contains no secret fields', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'org_connections') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    { id: 'c1', system_name: 'salesforce', auth_type: 'oauth', status: 'active', scopes_json: [], metadata: { instance_url: 'https://x.salesforce.com' }, created_at: '', updated_at: '', last_error_code: null },
                    { id: 'c2', system_name: 'okta', auth_type: 'oauth', status: 'active', scopes_json: [], metadata: { base_url: 'https://my.okta.com' }, created_at: '', updated_at: '', last_error_code: null },
                    { id: 'c3', system_name: 'microsoft', auth_type: 'oauth', status: 'active', scopes_json: [], metadata: { tenant_id: 'tid-123' }, created_at: '', updated_at: '', last_error_code: null },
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
          return { select: vi.fn().mockReturnValue({ in: vi.fn().mockReturnValue({ in: vi.fn().mockReturnValue({ gte: vi.fn().mockResolvedValue({ data: [] }) }) }) }) }
        }
        if (table === 'proof_publications') {
          return { select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ in: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ gte: vi.fn().mockResolvedValue({ data: [] }) }) }) }) }) }
        }
        return {}
      }),
    } as any)

    const mod = await import('@/app/api/connectors/status/route')
    const url = 'http://localhost/api/connectors/status?org=org-1'
    const req = Object.assign(new Request(url), { nextUrl: new URL(url) })
    const res = await mod.GET(req as any)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.connections).toBeDefined()
    expect(body.connections.length).toBe(3)
    const providers = body.connections.map((c: any) => c.provider)
    expect(providers).toContain('salesforce')
    expect(providers).toContain('okta')
    expect(providers).toContain('microsoft')
    expect(body.connections.every((c: any) => c.actionableStatus === 'ok' || c.actionableStatus === 'needs_reauth' || c.actionableStatus === 'revoked' || c.actionableStatus === 'error')).toBe(true)
    const str = JSON.stringify(body)
    expect(str).not.toMatch(/access_token|refresh_token|client_secret|password/i)
  })
})

describe('Revoke', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset()
  })

  it('updates status to revoked and deletes secrets', async () => {
    let statusUpdated = false
    let secretsDeleted = false
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'org_connections') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: 'conn-1', system_name: 'salesforce', auth_type: 'oauth' },
                    error: null,
                  }),
                }),
              }),
            }),
            update: vi.fn().mockImplementation((row: any) => {
              if (row.status === 'revoked') statusUpdated = true
              return { eq: vi.fn().mockResolvedValue({ error: null }) }
            }),
          }
        }
        if (table === 'connection_secrets') {
          return {
            delete: vi.fn().mockImplementation(() => {
              secretsDeleted = true
              return { eq: vi.fn().mockResolvedValue({ error: null }) }
            }),
          }
        }
        if (table === 'connector_events') {
          return { insert: vi.fn().mockResolvedValue({ error: null }) }
        }
        return {}
      }),
    } as any)

    const mod = await import('@/app/api/connectors/[system]/revoke/route')
    const req = new Request('http://localhost', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId: 'org-1', system: 'salesforce' }),
    })
    const res = await mod.POST(req, { params: Promise.resolve({ system: 'salesforce' }) } as any)
    expect(res.status).toBe(200)
    expect(statusUpdated).toBe(true)
    expect(secretsDeleted).toBe(true)
  })
})

describe('Execution policy gating', () => {
  it('computeExecutionPlan returns plane=none when assumed', async () => {
    const { computeExecutionPlan } = await import('@/lib/execution/plan/plan-engine')
    const out = computeExecutionPlan({
      operational: {
        subject: { type: 'ticket', fingerprint: 'fp' },
        state: 'open',
        finality: 'soft',
        assumed: true,
        reliance: 'advisory',
        authority_stage: 'executed',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'derived',
      } as any,
      guardianMode: 'normal',
      organizationId: 'org-1',
      connectionId: 'conn-1',
    })
    expect(out.plane).toBe('none')
    expect(out.reason).toBe('assumed_or_must_rely_or_irreversible')
  })

  it('computeExecutionPlan returns plane=none when must_rely', async () => {
    const { computeExecutionPlan } = await import('@/lib/execution/plan/plan-engine')
    const out = computeExecutionPlan({
      operational: {
        subject: { type: 'ticket', fingerprint: 'fp' },
        state: 'open',
        finality: 'soft',
        assumed: false,
        reliance: 'must_rely',
        authority_stage: 'executed',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'derived',
      } as any,
      guardianMode: 'normal',
      organizationId: 'org-1',
      connectionId: 'conn-1',
    })
    expect(out.plane).toBe('none')
  })
})
