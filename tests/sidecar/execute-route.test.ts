/**
 * Sidecar execute route — contract gates, guardian, scopes, idempotency, skill path.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { NextRequest } from 'next/server'

const mockVerify = vi.fn()
const mockGetSystemProtocolMode = vi.fn()
const mockBuildOperationalState = vi.fn()
const mockGetScopesForDevice = vi.fn()
const mockGetScopesForConnection = vi.fn()
const mockPickSkill = vi.fn()
const mockComputeExecutionPlan = vi.fn()
const mockRouteExecutionPlan = vi.fn()
const mockIncrementProtocolMetric = vi.fn()
const mockGetMaxBehaviorModeForOrg = vi.fn()

vi.mock('@/lib/sidecar/device-token', () => ({ verifyDeviceToken: (...args: unknown[]) => mockVerify(...args) }))
vi.mock('@/lib/guardian/mode', () => ({ getSystemProtocolMode: () => mockGetSystemProtocolMode() }))
vi.mock('@/lib/standard/state-primitive', () => ({ buildOperationalState: (...args: unknown[]) => mockBuildOperationalState(...args) }))
vi.mock('@/lib/execution/scopes', () => ({
  getScopesForDevice: (...args: unknown[]) => mockGetScopesForDevice(...args),
  getScopesForConnection: (...args: unknown[]) => mockGetScopesForConnection(...args),
  isPlaneAllowedByScopes: () => true,
  isActionAllowedByScopes: () => true,
}))
vi.mock('@/lib/skills/picker', () => ({ pickSkill: (...args: unknown[]) => mockPickSkill(...args) }))
vi.mock('@/lib/skills/instantiate', () => ({
  instantiatePlanFromSkill: () => ({
    plane: 'sidecar',
    steps: [{ actionKey: 'repair_drift', payload: {}, nonDestructiveOnly: false }],
    manualLoginRequired: false,
  }),
}))
vi.mock('@/lib/skills/runs', () => ({
  recordSkillRun: vi.fn(() => Promise.resolve('run-1')),
  updateSkillRunStatus: vi.fn(() => Promise.resolve()),
  touchSkillLastUsed: vi.fn(() => Promise.resolve()),
}))
vi.mock('@/lib/execution/plan/plan-engine', () => ({
  computeExecutionPlan: (...args: unknown[]) => mockComputeExecutionPlan(...args),
}))
vi.mock('@/lib/execution/router', () => ({ routeExecutionPlan: (...args: unknown[]) => mockRouteExecutionPlan(...args) }))
vi.mock('@/lib/invariants/metrics', () => ({ incrementProtocolMetric: (...args: unknown[]) => mockIncrementProtocolMetric(...args) }))
vi.mock('@/lib/network/behavior-modes', () => ({ getMaxBehaviorModeForOrg: (...args: unknown[]) => mockGetMaxBehaviorModeForOrg(...args) }))

const createChain = vi.hoisted(() => {
  return function makeChain() {
    const maybeSingle = vi.fn(() => Promise.resolve({ data: null, error: null }))
    const limit = vi.fn(() => ({ maybeSingle }))
    const gte = vi.fn(() => ({ limit }))
    const inFn = vi.fn(() => ({ gte }))
    const eq = vi.fn(() => ({ eq, in: inFn, gte, limit, maybeSingle }))
    const select = vi.fn(() => ({ eq, gte, in: inFn, limit, maybeSingle }))
    return {
      from: vi.fn(() => ({
        select,
        update: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
        insert: vi.fn(() => ({ select: vi.fn(() => ({ single: vi.fn(() => Promise.resolve({ data: { id: 'plan-1' }, error: null })) })) })),
      })),
    }
  }
})

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => Promise.resolve(createChain())),
}))

describe('POST /api/sidecar/execute', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockVerify.mockReturnValue({ orgId: 'org-1', deviceId: 'dev-1' })
    mockGetSystemProtocolMode.mockResolvedValue({ mode: 'normal' })
    mockGetScopesForDevice.mockResolvedValue([{ enabled: true, allowedPlanes: ['sidecar'], allowedActionKeys: ['repair_drift'] }])
    mockGetScopesForConnection.mockResolvedValue([])
    mockPickSkill.mockResolvedValue(null)
    mockGetMaxBehaviorModeForOrg.mockResolvedValue('verify')
    mockComputeExecutionPlan.mockReturnValue({
      plane: 'sidecar',
      steps: [{ actionKey: 'repair_drift', payload: {}, nonDestructiveOnly: false }],
      manualLoginRequired: false,
    })
    mockRouteExecutionPlan.mockResolvedValue({ routed: true, plane: 'sidecar', idempotencyKey: 'k1', manualLoginRequired: false })
  })

  it('returns skipped_by_contract when assumed is true', async () => {
    mockBuildOperationalState.mockResolvedValue({
      subject: { type: 'task', fingerprint: 'fp-1' },
      state: 'open',
      assumed: true,
      reliance: 'advisory',
      finality: 'soft',
    })

    const route = await import('@/app/api/sidecar/execute/route')
    const req = new Request('http://localhost/api/sidecar/execute', {
      method: 'POST',
      headers: { Authorization: 'Bearer fake-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject_type: 'task', subject_fingerprint: 'fp-1', mode: 'skill' }),
    })
    const res = await route.POST(req as NextRequest)
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.decision).toBe('skipped_by_contract')
    expect(data.reasonCode).toBe('assumed_or_must_rely_or_irreversible')
  })

  it('returns blocked_guardian when guardian is halted', async () => {
    mockGetSystemProtocolMode.mockResolvedValue({ mode: 'halted' })
    mockBuildOperationalState.mockResolvedValue({
      subject: { type: 'task', fingerprint: 'fp-1' },
      state: 'open',
      assumed: false,
      reliance: 'advisory',
      finality: 'soft',
    })

    const route = await import('@/app/api/sidecar/execute/route')
    const req = new Request('http://localhost/api/sidecar/execute', {
      method: 'POST',
      headers: { Authorization: 'Bearer fake-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject_type: 'task', subject_fingerprint: 'fp-1', mode: 'skill' }),
    })
    const res = await route.POST(req as NextRequest)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.decision).toBe('blocked_guardian')
  })

  it('returns manual_login_required when tab_context_hash mismatch', async () => {
    mockBuildOperationalState.mockResolvedValue({
      subject: { type: 'task', fingerprint: 'fp-1' },
      state: 'open',
      assumed: false,
      reliance: 'advisory',
      finality: 'soft',
    })

    const route = await import('@/app/api/sidecar/execute/route')
    const req = new Request('http://localhost/api/sidecar/execute', {
      method: 'POST',
      headers: { Authorization: 'Bearer fake-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject_type: 'task',
        subject_fingerprint: 'fp-1',
        mode: 'skill',
        tab_context: { tab_context_hash: 'current-hash' },
        expected_tab_context_hash: 'expected-other-hash',
      }),
    })
    const res = await route.POST(req as NextRequest)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.decision).toBe('manual_login_required')
    expect(data.reasonCode).toBe('tab_context_mismatch')
  })

  it('fallback to plan-engine when no skill and returns enqueued when route succeeds', async () => {
    mockBuildOperationalState.mockResolvedValue({
      subject: { type: 'task', fingerprint: 'fp-1' },
      state: 'open',
      assumed: false,
      reliance: 'advisory',
      finality: 'soft',
    })
    mockPickSkill.mockResolvedValue(null)

    const route = await import('@/app/api/sidecar/execute/route')
    const req = new Request('http://localhost/api/sidecar/execute', {
      method: 'POST',
      headers: { Authorization: 'Bearer fake-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject_type: 'task', subject_fingerprint: 'fp-1', mode: 'next' }),
    })
    const res = await route.POST(req as NextRequest)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.decision).toBe('enqueued')
    expect(data.plane).toBe('sidecar')
    expect(mockComputeExecutionPlan).toHaveBeenCalled()
    expect(mockRouteExecutionPlan).toHaveBeenCalled()
  })
})
