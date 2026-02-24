/**
 * RC v1.9 — Idempotency Cross-Plane Test
 * 
 * Ensures same logical attempt cannot be double-executed across planes:
 * - /api/sidecar/execute
 * - autopilot cron
 * - repair orchestrator
 * - connector cron retry
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { buildExecutionIdempotencyKey } from '@/lib/execution/idempotency'
import { claimIdempotencyKey } from '@/lib/execution/idempotency-claim'
import { routeExecutionPlan } from '@/lib/execution/router'
import { createSupabaseMock } from '@/tests/helpers/supabase-mock'

// Mock Supabase before imports
const mock = createSupabaseMock()
vi.mock('@/lib/supabase/server', () => ({
  createClient: mock.createClient,
}))
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: mock.createClient,
}))

describe('RC v1.9: Idempotency Cross-Plane', () => {
  const orgId = '00000000-0000-0000-0000-000000000001'
  const subjectType = 'invoice'
  const subjectFingerprint = 'inv-test-123'
  const executionEventId = 'evt-test-456'
  
  let idempotencyKeys: Map<string, any> = new Map()
  let connectorQueue: any[] = []
  let sidecarPlans: any[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    idempotencyKeys.clear()
    connectorQueue = []
    sidecarPlans = []

    // Mock execution_idempotency_keys table
    mock.queryChain.insert.mockImplementation((data: any) => {
      const key = `${data.organization_id}:${data.idempotency_key}`
      if (idempotencyKeys.has(key)) {
        return {
          ...mock.queryChain,
          single: vi.fn(() => Promise.resolve({
            data: null,
            error: { code: '23505', message: 'duplicate key' },
          })),
        }
      }
      idempotencyKeys.set(key, data)
      return {
        ...mock.queryChain,
        single: vi.fn(() => Promise.resolve({ data, error: null })),
      }
    })

    mock.queryChain.select.mockImplementation(() => {
      return {
        ...mock.queryChain,
        eq: vi.fn(() => ({
          ...mock.queryChain,
          eq: vi.fn(() => ({
            ...mock.queryChain,
            single: vi.fn(() => {
              const key = `${orgId}:${subjectFingerprint}`
              const existing = Array.from(idempotencyKeys.values()).find(
                (k: any) => k.organization_id === orgId && k.idempotency_key === subjectFingerprint
              )
              return Promise.resolve({ data: existing || null, error: null })
            }),
          })),
        })),
      }
    })

    // Mock connector_execution_queue
    mock.queryChain.upsert.mockImplementation((data: any) => {
      const existing = connectorQueue.find(
        (q) => q.connection_id === data.connection_id && q.idempotency_key === data.idempotency_key
      )
      if (existing) {
        return {
          ...mock.queryChain,
          single: vi.fn(() => Promise.resolve({ data: existing, error: null })),
        }
      }
      connectorQueue.push({ ...data, id: `queue-${connectorQueue.length + 1}` })
      return {
        ...mock.queryChain,
        single: vi.fn(() => Promise.resolve({ data: connectorQueue[connectorQueue.length - 1], error: null })),
      }
    })

    // Mock sidecar_plan_requests
    mock.queryChain.insert.mockImplementation((data: any) => {
      const existing = sidecarPlans.find((p) => p.idempotency_key === data.idempotency_key)
      if (existing) {
        return {
          ...mock.queryChain,
          single: vi.fn(() => Promise.resolve({
            data: null,
            error: { code: '23505', message: 'duplicate key' },
          })),
        }
      }
      sidecarPlans.push({ ...data, id: `plan-${sidecarPlans.length + 1}` })
      return {
        ...mock.queryChain,
        single: vi.fn(() => Promise.resolve({ data: sidecarPlans[sidecarPlans.length - 1], error: null })),
      }
    })
  })

  it('prevents duplicate enqueue from sidecar execute and connector cron', async () => {
    const key = buildExecutionIdempotencyKey({
      orgId,
      subjectType,
      subjectFingerprint,
      executionEventId,
      intentId: null,
      plane: 'connectors',
      mode: 'next',
      actionKeySequenceHash: 'action-123',
    })

    // First claim (sidecar execute)
    const claim1 = await claimIdempotencyKey(mock.mockClient, orgId, key, 'sidecar')
    expect(claim1.claimed).toBe(true)

    // Second claim (connector cron retry) - should fail
    const claim2 = await claimIdempotencyKey(mock.mockClient, orgId, key, 'connectors')
    expect(claim2.claimed).toBe(false)
    expect(claim2.existingSource).toBe('sidecar')
  })

  it('prevents duplicate enqueue when requests interleave (race condition)', async () => {
    const key = buildExecutionIdempotencyKey({
      orgId,
      subjectType,
      subjectFingerprint,
      executionEventId,
      intentId: null,
      plane: 'connectors',
      mode: 'next',
      actionKeySequenceHash: 'action-123',
    })

    // Simulate race: both claim simultaneously
    const [claim1, claim2] = await Promise.all([
      claimIdempotencyKey(mock.mockClient, orgId, key, 'connectors'),
      claimIdempotencyKey(mock.mockClient, orgId, key, 'sidecar'),
    ])

    // Only one should succeed
    const successes = [claim1, claim2].filter((c) => c.claimed)
    expect(successes.length).toBe(1)

    // The other should be rejected
    const failures = [claim1, claim2].filter((c) => !c.claimed)
    expect(failures.length).toBe(1)
  })

  it('ensures only one execution_idempotency_keys row per logical attempt', async () => {
    const key = buildExecutionIdempotencyKey({
      orgId,
      subjectType,
      subjectFingerprint,
      executionEventId,
      intentId: null,
      plane: 'connectors',
      mode: 'next',
      actionKeySequenceHash: 'action-123',
    })

    // Claim from multiple planes
    await claimIdempotencyKey(mock.mockClient, orgId, key, 'connectors')
    await claimIdempotencyKey(mock.mockClient, orgId, key, 'sidecar').catch(() => {})
    await claimIdempotencyKey(mock.mockClient, orgId, key, 'runtime_node').catch(() => {})

    // Should have only one row
    const keys = Array.from(idempotencyKeys.values()).filter(
      (k: any) => k.organization_id === orgId && k.idempotency_key === key
    )
    expect(keys.length).toBe(1)
  })

  it('ensures only one enqueue per plane table', async () => {
    const key = buildExecutionIdempotencyKey({
      orgId,
      subjectType,
      subjectFingerprint,
      executionEventId,
      intentId: null,
      plane: 'connectors',
      mode: 'next',
      actionKeySequenceHash: 'action-123',
    })

    // Mock routeExecutionPlan for connectors
    const plan = {
      plane: 'connectors' as const,
      steps: [{ actionKey: 'action-123', payload: {} }],
      manualLoginRequired: false,
    }

    // First enqueue
    const result1 = await routeExecutionPlan({
      organizationId: orgId,
      subjectType,
      subjectFingerprint,
      executionEventId,
      plan,
      connectionId: 'conn-123',
      deviceId: null,
    })

    expect(result1.routed).toBe(true)
    expect(connectorQueue.length).toBe(1)

    // Second enqueue with same key - should be blocked by claiming
    const result2 = await routeExecutionPlan({
      organizationId: orgId,
      subjectType,
      subjectFingerprint,
      executionEventId,
      plan,
      connectionId: 'conn-123',
      deviceId: null,
    })

    // Should be blocked (already claimed)
    expect(result2.routed).toBe(false)
    expect(result2.error).toContain('already_enqueued')
    expect(connectorQueue.length).toBe(1) // Still only one
  })
})
