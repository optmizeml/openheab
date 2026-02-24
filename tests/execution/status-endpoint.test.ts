/**
 * GET /api/org/[id]/execution/status — no secrets, correct counts, stable shape
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/execution/org-status', () => ({ getExecutionStatus: vi.fn() }))

const { createClient } = await import('@/lib/supabase/server')
const { getExecutionStatus } = await import('@/lib/execution/org-status')

describe('GET /api/org/[id]/execution/status', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-1' } },
          error: null,
        }),
      },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { organization_id: 'org-1' },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      }),
    } as any)
    vi.mocked(getExecutionStatus).mockResolvedValue({
      organizationId: 'org-1',
      planes: {
        connectors: {
          pending: 0,
          succeeded_7d: 5,
          failed_7d: 1,
          blocked_7d: 0,
          connections: [
            { connectionId: 'c1', provider: 'slack', status: 'active', pendingFinishCount: 0, failed7d: 0, blocked7d: 0 },
          ],
        },
        sidecar: {
          devicesLastSeen: [{ deviceId: 'd1', lastSeen: '2025-01-01T00:00:00Z' }],
          pendingPlans: 0,
          manualLoginRequiredCount: 0,
          succeeded_7d: 2,
          failed_7d: 0,
        },
        runtime_node: {
          pending: 0,
          failed: 0,
          succeeded_7d: 0,
          failed_7d: 0,
        },
      },
      manualLoginQueue: [],
    })
  })

  it('returns 401 when not authenticated', async () => {
    vi.mocked(createClient).mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) },
      from: vi.fn(),
    } as any)
    const mod = await import('@/app/api/org/[id]/execution/status/route')
    const res = await mod.GET(new Request('http://localhost'), { params: Promise.resolve({ id: 'org-1' }) } as any)
    expect(res.status).toBe(401)
  })

  it('returns 403 when not org member', async () => {
    vi.mocked(createClient).mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }) },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          }),
        }),
      }),
    } as any)
    const mod = await import('@/app/api/org/[id]/execution/status/route')
    const res = await mod.GET(new Request('http://localhost'), { params: Promise.resolve({ id: 'org-1' }) } as any)
    expect(res.status).toBe(403)
  })

  it('returns 200 with stable shape and no secrets', async () => {
    const mod = await import('@/app/api/org/[id]/execution/status/route')
    const res = await mod.GET(new Request('http://localhost'), { params: Promise.resolve({ id: 'org-1' }) } as any)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.organizationId).toBe('org-1')
    expect(body.planes).toBeDefined()
    expect(body.planes.connectors).toBeDefined()
    expect(body.planes.connectors.pending).toBe(0)
    expect(body.planes.connectors.succeeded_7d).toBe(5)
    expect(body.planes.connectors.failed_7d).toBe(1)
    expect(body.planes.connectors.connections).toHaveLength(1)
    expect(body.planes.sidecar).toBeDefined()
    expect(body.planes.runtime_node).toBeDefined()
    expect(body.manualLoginQueue).toEqual([])
    const str = JSON.stringify(body)
    expect(str).not.toMatch(/access_token|refresh_token|client_secret|password|secret/i)
  })
})
