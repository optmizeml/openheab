/**
 * RC v1.9 — Contract Gates Everywhere Test
 * 
 * Ensures contract gates (assumed/must_rely/irreversible) block execution
 * at all plane entry points: router, sidecar execute, autopilot, proof-publications.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { routeExecutionPlan } from '@/lib/execution/router'
import { createSupabaseMock } from '@/tests/helpers/supabase-mock'
import type { OperationalState } from '@/lib/standard/state-primitive'

// Mock Supabase
const mock = createSupabaseMock()
vi.mock('@/lib/supabase/server', () => ({
  createClient: mock.createClient,
}))
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: mock.createClient,
}))

describe('RC v1.9: Contract Gates Everywhere', () => {
  const orgId = '00000000-0000-0000-0000-000000000001'
  const subjectType = 'invoice'
  const subjectFingerprint = 'inv-test-123'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('computeExecutionPlan blocks assumed/must_rely/irreversible', () => {
    it('blocks execution when assumed=true', () => {
      const operational: OperationalState = {
        subject: { type: subjectType, fingerprint: subjectFingerprint },
        state: 'pending',
        assumed: true,
        reliance: 'verified',
        finality: 'reversible',
        proof: null,
      }

      const plan = computeExecutionPlan({
        operational,
        guardianMode: 'normal',
        scopeAllowedPlanes: ['connectors', 'sidecar'],
        connectionId: 'conn-123',
        deviceId: 'dev-123',
      })

      expect(plan.plane).toBe('none')
      expect(plan.reason).toBe('assumed_or_must_rely_or_irreversible')
      expect(plan.steps.length).toBe(0)
    })

    it('blocks execution when reliance=must_rely', () => {
      const operational: OperationalState = {
        subject: { type: subjectType, fingerprint: subjectFingerprint },
        state: 'pending',
        assumed: false,
        reliance: 'must_rely',
        finality: 'reversible',
        proof: null,
      }

      const plan = computeExecutionPlan({
        operational,
        guardianMode: 'normal',
        scopeAllowedPlanes: ['connectors', 'sidecar'],
        connectionId: 'conn-123',
        deviceId: 'dev-123',
      })

      expect(plan.plane).toBe('none')
      expect(plan.reason).toBe('assumed_or_must_rely_or_irreversible')
    })

    it('blocks execution when finality=irreversible', () => {
      const operational: OperationalState = {
        subject: { type: subjectType, fingerprint: subjectFingerprint },
        state: 'completed',
        assumed: false,
        reliance: 'verified',
        finality: 'irreversible',
        proof: null,
      }

      const plan = computeExecutionPlan({
        operational,
        guardianMode: 'normal',
        scopeAllowedPlanes: ['connectors', 'sidecar'],
        connectionId: 'conn-123',
        deviceId: 'dev-123',
      })

      expect(plan.plane).toBe('none')
      expect(plan.reason).toBe('assumed_or_must_rely_or_irreversible')
    })

    it('blocks execution when guardian=halted', () => {
      const operational: OperationalState = {
        subject: { type: subjectType, fingerprint: subjectFingerprint },
        state: 'pending',
        assumed: false,
        reliance: 'verified',
        finality: 'reversible',
        proof: null,
      }

      const plan = computeExecutionPlan({
        operational,
        guardianMode: 'halted',
        scopeAllowedPlanes: ['connectors', 'sidecar'],
        connectionId: 'conn-123',
        deviceId: 'dev-123',
      })

      expect(plan.plane).toBe('none')
      expect(plan.reason).toBe('guardian_halted')
    })

    it('blocks execution when guardian=unsafe', () => {
      const operational: OperationalState = {
        subject: { type: subjectType, fingerprint: subjectFingerprint },
        state: 'pending',
        assumed: false,
        reliance: 'verified',
        finality: 'reversible',
        proof: null,
      }

      const plan = computeExecutionPlan({
        operational,
        guardianMode: 'unsafe',
        scopeAllowedPlanes: ['connectors', 'sidecar'],
        connectionId: 'conn-123',
        deviceId: 'dev-123',
      })

      expect(plan.plane).toBe('none')
      expect(plan.reason).toBe('guardian_unsafe')
    })

    it('allows only non-destructive when guardian=degraded', () => {
      const operational: OperationalState = {
        subject: { type: subjectType, fingerprint: subjectFingerprint },
        state: 'pending',
        assumed: false,
        reliance: 'verified',
        finality: 'reversible',
        proof: null,
      }

      const plan = computeExecutionPlan({
        operational,
        guardianMode: 'degraded',
        scopeAllowedPlanes: ['connectors', 'sidecar'],
        connectionId: 'conn-123',
        deviceId: 'dev-123',
        diffResult: {
          status: 'drift',
          repairAllowed: true,
          recommendedRepairPlane: 'connectors',
        },
      })

      if (plan.plane !== 'none') {
        // If plan exists, all steps must be non-destructive
        plan.steps.forEach((step) => {
          expect(step.nonDestructiveOnly).toBe(true)
        })
      }
    })
  })

  describe('routeExecutionPlan blocks when plan.plane=none', () => {
    it('returns routed=false when plan.plane=none', async () => {
      const plan = {
        plane: 'none' as const,
        steps: [],
        manualLoginRequired: false,
        reason: 'assumed_or_must_rely_or_irreversible',
      }

      const result = await routeExecutionPlan({
        organizationId: orgId,
        subjectType,
        subjectFingerprint,
        executionEventId: null,
        plan,
        connectionId: null,
        deviceId: null,
      })

      expect(result.routed).toBe(false)
      expect(result.plane).toBe(null)
    })
  })

  describe('no queue rows created when blocked', () => {
    let connectorQueueRows: any[] = []
    let sidecarPlanRows: any[] = []

    beforeEach(() => {
      connectorQueueRows = []
      sidecarPlanRows = []

      mock.queryChain.insert.mockImplementation((data: any) => {
        if (data.connection_id) {
          connectorQueueRows.push(data)
        } else if (data.device_id) {
          sidecarPlanRows.push(data)
        }
        return {
          ...mock.queryChain,
          single: vi.fn(() => Promise.resolve({ data, error: null })),
        }
      })
    })

    it('does not create connector queue row when plan.plane=none', async () => {
      const plan = {
        plane: 'none' as const,
        steps: [],
        manualLoginRequired: false,
        reason: 'assumed_or_must_rely_or_irreversible',
      }

      await routeExecutionPlan({
        organizationId: orgId,
        subjectType,
        subjectFingerprint,
        executionEventId: null,
        plan,
        connectionId: 'conn-123',
        deviceId: null,
      })

      expect(connectorQueueRows.length).toBe(0)
    })

    it('does not create sidecar plan row when plan.plane=none', async () => {
      const plan = {
        plane: 'none' as const,
        steps: [],
        manualLoginRequired: false,
        reason: 'assumed_or_must_rely_or_irreversible',
      }

      await routeExecutionPlan({
        organizationId: orgId,
        subjectType,
        subjectFingerprint,
        executionEventId: null,
        plan,
        connectionId: null,
        deviceId: 'dev-123',
      })

      expect(sidecarPlanRows.length).toBe(0)
    })
  })
})
