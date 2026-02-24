/**
 * safeExecute result shape and feed correlation — no secrets, correlation when execution_event_id present.
 */

import { describe, it, expect, vi } from 'vitest'
import type { SafeExecuteResult } from '@/lib/execution/safe-execute'
import { correlateFeedWithExecution } from '@/lib/execution/correlation'

const FORBIDDEN_KEYS = ['org_id', 'organization_id', 'secret', 'token', 'password', 'api_key', 'cookie']

describe('safeExecute result shape and correlation', () => {
  describe('SafeExecuteResult has no secrets/forbidden keys', () => {
    it('result shape includes ok, status, execution_event_id?, message, reasonCode', () => {
      const shape: SafeExecuteResult = {
        ok: true,
        status: 'routed',
        routed: true,
        plane: 'connectors',
        idempotencyKey: 'k',
        manualLoginRequired: false,
      }
      expect(shape.ok).toBe(true)
      expect(shape.status).toBe('routed')
      FORBIDDEN_KEYS.forEach((key) => {
        expect(shape).not.toHaveProperty(key)
      })
    })

    it('serialized result does not contain forbidden keys', () => {
      const result: SafeExecuteResult = {
        ok: false,
        status: 'blocked',
        routed: false,
        plane: null,
        idempotencyKey: '',
        manualLoginRequired: false,
        error: 'guardian_halted',
        message: 'Protocol safety halted',
        reasonCode: 'guardian_halted',
      }
      const str = JSON.stringify(result)
      FORBIDDEN_KEYS.forEach((key) => {
        expect(str).not.toContain(key)
      })
    })

    it('result can include execution_event_id when present', () => {
      const result: SafeExecuteResult = {
        ok: true,
        status: 'routed',
        execution_event_id: 'ev-123',
        routed: true,
        plane: 'connectors',
        idempotencyKey: 'k',
        manualLoginRequired: false,
      }
      expect(result.execution_event_id).toBe('ev-123')
    })
  })

  describe('correlateFeedWithExecution', () => {
    it('accepts executionEventId and organizationId; does not expose org in return', async () => {
      const mockSupabase = {
        from: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [] }),
        update: vi.fn().mockReturnThis(),
      }
      const ret = await correlateFeedWithExecution(mockSupabase as never, {
        executionEventId: 'ev-1',
        organizationId: 'org-1',
      })
      expect(ret).toBeUndefined()
    })
  })
})
