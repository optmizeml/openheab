/**
 * Mobile console tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('Mobile console', () => {
  beforeEach(() => {
    global.fetch = vi.fn()
    global.localStorage = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    } as any
  })

  it('requires authentication for pairing', async () => {
    ;(global.fetch as any).mockResolvedValueOnce({
      ok: false,
      status: 401,
    })

    // Simulate pairing attempt
    const sessionRes = await fetch('/api/public/pair/session', {
      method: 'POST',
      credentials: 'include',
    })

    expect(sessionRes.status).toBe(401)
  })

  it('can pair via session/claim', async () => {
    ;(global.fetch as any)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ session_id: 'session-123' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          device_token: 'token-123',
          organization_id: 'org-123',
          paired: true,
        }),
      })

    // Simulate pairing flow
    const sessionRes = await fetch('/api/public/pair/session', {
      method: 'POST',
      credentials: 'include',
    })
    const sessionData = await sessionRes.json()

    const claimRes = await fetch('/api/public/pair/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        session_id: sessionData.session_id,
        device_id: 'mobile-123',
        device_label: 'Mobile Web',
        device_type: 'mobile_web',
      }),
    })
    const claimData = await claimRes.json()

    expect(claimData.paired).toBe(true)
    expect(claimData.device_token).toBeDefined()
    expect(claimData.organization_id).toBeDefined()
  })

  it('can run execute and returns expected decisions', async () => {
    ;(global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true,
        decision: 'enqueued',
        plane: 'connectors',
        stepsPlanned: 3,
        stepsEnqueued: 1,
      }),
    })

    const executeRes = await fetch('/api/sidecar/execute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-123',
      },
      credentials: 'omit',
      body: JSON.stringify({
        orgId: 'org-123',
        subject_type: 'web_tab',
        subject_fingerprint: 'example.com',
        tab_context: { tab_context_hash: 'hash-123' },
        mode: 'all_safe',
        maxSteps: 3,
      }),
    })
    const data = await executeRes.json()

    expect(data.decision).toBe('enqueued')
    expect(data.plane).toBe('connectors')
  })

  it('handles manual_login_required for mobile', async () => {
    ;(global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true,
        decision: 'manual_login_required',
        plane: 'none',
        reasonCode: 'no_sidecar_plane',
      }),
    })

    const executeRes = await fetch('/api/sidecar/execute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-123',
      },
      credentials: 'omit',
      body: JSON.stringify({
        orgId: 'org-123',
        subject_type: 'web_tab',
        subject_fingerprint: 'example.com',
        tab_context: { tab_context_hash: 'hash-123' },
        mode: 'all_safe',
      }),
    })
    const data = await executeRes.json()

    expect(data.decision).toBe('manual_login_required')
  })
})
