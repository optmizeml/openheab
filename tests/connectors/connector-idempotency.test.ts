/**
 * ZERO-TOUCH CONNECTORS — Idempotency Tests
 *
 * Ensures connector_action_records idempotency: second run with same key skips adapter.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import {
  buildConnectorIdempotencyKey,
  findConnectorActionRecord,
  recordConnectorActionRecord,
} from '@/lib/execution-connectors/idempotency'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

vi.mock('@/lib/execution-connectors/registry', () => ({
  getActiveConnection: vi.fn(),
  getConnectorClient: vi.fn(),
}))

vi.mock('@/lib/guardian/mode', () => ({
  getSystemProtocolMode: vi.fn(),
}))

vi.mock('@/lib/execution-connectors/execution-policy', () => ({
  computeExecutionPermission: vi.fn(),
}))

vi.mock('@/lib/vnel/workflow-execution-map', () => ({
  getAdapterActionsForWorkflow: vi.fn(),
}))

const { createClient } = await import('@/lib/supabase/server')

describe('Connector Idempotency', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset()
  })

  describe('migration 162 sanity', () => {
    it('migration 162 defines connector_action_records with UNIQUE(connection_id, idempotency_key)', () => {
      const migrationPath = path.join(
        process.cwd(),
        'supabase/migrations/162_zero_touch_execution_connectors.sql'
      )
      const sql = fs.readFileSync(migrationPath, 'utf-8')
      expect(sql).toContain('connector_action_records')
      expect(sql).not.toMatch(/CREATE TABLE[^;]*adapter_action_records/)
      expect(sql).toMatch(/UNIQUE\s*\(\s*connection_id\s*,\s*idempotency_key\s*\)/)
    })
  })

  describe('buildConnectorIdempotencyKey', () => {
    it('produces deterministic sha256 key from connection + action + optional ids', () => {
      const key1 = buildConnectorIdempotencyKey({
        connectionId: 'conn-1',
        actionKey: 'jira.close_ticket',
        externalRecordId: null,
        executionEventId: 'evt-1',
      })
      const key2 = buildConnectorIdempotencyKey({
        connectionId: 'conn-1',
        actionKey: 'jira.close_ticket',
        externalRecordId: null,
        executionEventId: 'evt-1',
      })
      expect(key1).toBe(key2)
      expect(key1).toMatch(/^[a-f0-9]{64}$/)
    })

    it('produces different keys for different action or connection', () => {
      const keyA = buildConnectorIdempotencyKey({
        connectionId: 'conn-1',
        actionKey: 'jira.close_ticket',
      })
      const keyB = buildConnectorIdempotencyKey({
        connectionId: 'conn-1',
        actionKey: 'jira.comment',
      })
      const keyC = buildConnectorIdempotencyKey({
        connectionId: 'conn-2',
        actionKey: 'jira.close_ticket',
      })
      expect(keyA).not.toBe(keyB)
      expect(keyA).not.toBe(keyC)
    })
  })

  describe('findConnectorActionRecord', () => {
    it('returns null when no record exists', async () => {
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null }),
              }),
            }),
          }),
        }),
      } as any)

      const result = await findConnectorActionRecord('conn-1', 'key-abc')
      expect(result).toBeNull()
    })

    it('returns existing record when present', async () => {
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { id: 42, outcome: 'completed' },
                }),
              }),
            }),
          }),
        }),
      } as any)

      const result = await findConnectorActionRecord('conn-1', 'key-abc')
      expect(result).toEqual({ id: 42, outcome: 'completed' })
    })
  })

  describe('recordConnectorActionRecord', () => {
    it('returns inserted on success', async () => {
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockResolvedValue({ error: null }),
        }),
      } as any)

      const result = await recordConnectorActionRecord({
        connectionId: 'conn-1',
        idempotencyKey: 'key-abc',
        actionKey: 'jira.close_ticket',
        outcome: 'completed',
      })
      expect(result).toBe('inserted')
    })

    it('returns duplicate on unique violation (23505)', async () => {
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockResolvedValue({
            error: { code: '23505', message: 'duplicate key' },
          }),
        }),
      } as any)

      const result = await recordConnectorActionRecord({
        connectionId: 'conn-1',
        idempotencyKey: 'key-abc',
        actionKey: 'jira.close_ticket',
        outcome: 'completed',
      })
      expect(result).toBe('duplicate')
    })

    it('throws on other insert errors', async () => {
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockResolvedValue({
            error: { code: '23503', message: 'foreign key violation' },
          }),
        }),
      } as any)

      await expect(
        recordConnectorActionRecord({
          connectionId: 'conn-1',
          idempotencyKey: 'key-abc',
          actionKey: 'jira.close_ticket',
          outcome: 'completed',
        })
      ).rejects.toMatchObject({ code: '23503' })
    })
  })

  describe('runner idempotency', () => {
    it('first run inserts connector_action_records and executes adapter; second run skips adapter (no duplicate)', async () => {
      const executeActionSpy = vi.fn().mockResolvedValue({
        success: true,
        externalId: 'ext-123',
      })

      const storedByKey = new Map<string, { id: number; outcome: string }>()
      let connId = ''
      let idemKey = ''

      const from = vi.fn((table: string) => {
        if (table === 'connector_action_records') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockImplementation((col: string, val: string) => {
                if (col === 'connection_id') connId = val
                return {
                  eq: vi.fn().mockImplementation((c: string, v: string) => {
                    if (c === 'idempotency_key') idemKey = v
                    const key = `${connId}:${idemKey}`
                    const existing = storedByKey.get(key)
                    return {
                      maybeSingle: vi.fn().mockResolvedValue({
                        data: existing ?? null,
                      }),
                    }
                  }),
                }
              }),
            }),
            insert: vi.fn().mockImplementation((row: { connection_id: string; idempotency_key: string; outcome: string }) => {
              const key = `${row.connection_id}:${row.idempotency_key}`
              storedByKey.set(key, { id: storedByKey.size + 1, outcome: row.outcome })
              return Promise.resolve({ error: null })
            }),
          }
        }
        const intentData = {
          id: 'intent-1',
          organization_id: 'org-1',
          external_system: 'jira',
          workflow_name: 'vendor/jira-close-ticket',
          subject_type: 'ticket',
          subject_fingerprint: 'fp-1',
          intended_action: 'close_ticket_confirmed',
          status: 'accepted',
          metadata: {},
        }
        const chain: any = {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          neq: vi.fn().mockReturnThis(),
          or: vi.fn().mockReturnThis(),
          not: vi.fn().mockReturnThis(),
          limit: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: null }),
            maybeSingle: vi.fn().mockResolvedValue({ data: null }),
          }),
          order: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({ data: null }),
              maybeSingle: vi.fn().mockResolvedValue({ data: null }),
            }),
          }),
          single: vi.fn().mockImplementation(() =>
            Promise.resolve({
              data:
                table === 'delegation_intents'
                  ? intentData
                  : table === 'delegated_workflows'
                    ? { execution_mode: 'execute' }
                    : null,
            })
          ),
          maybeSingle: vi.fn().mockResolvedValue({ data: null }),
          update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({}) }),
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: null }) }),
          }),
        }
        return chain
      })

      vi.mocked(createClient).mockResolvedValue({ from } as any)

      const registry = await import('@/lib/execution-connectors/registry')
      const guardian = await import('@/lib/guardian/mode')
      const policy = await import('@/lib/execution-connectors/execution-policy')
      const workflowMap = await import('@/lib/vnel/workflow-execution-map')

      vi.mocked(registry.getActiveConnection).mockResolvedValue({
        id: 'conn-1',
        organizationId: 'org-1',
        systemName: 'jira',
        authType: 'oauth',
        status: 'active',
        scopes: [],
        metadata: {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      vi.mocked(registry.getConnectorClient).mockResolvedValue({
        executeAction: executeActionSpy,
      } as any)
      vi.mocked(guardian.getSystemProtocolMode).mockResolvedValue({
        mode: 'normal',
        reason: null,
        updated_at: new Date().toISOString(),
      })
      vi.mocked(policy.computeExecutionPermission).mockReturnValue({
        allowedActions: ['transition_issue'],
        blockedActions: [],
        reasonCodes: [],
      })
      vi.mocked(workflowMap.getAdapterActionsForWorkflow).mockReturnValue([
        { systemName: 'jira', action: 'transition_issue', params: {} },
      ])

      const { processOneDelegatedIntent } = await import('@/lib/vnel/delegation-runner')

      await processOneDelegatedIntent('tracking-1')
      const adapterCallsFirst = executeActionSpy.mock.calls.length
      const recordsAfterFirst = storedByKey.size

      await processOneDelegatedIntent('tracking-1')
      const adapterCallsSecond = executeActionSpy.mock.calls.length
      const recordsAfterSecond = storedByKey.size

      expect(adapterCallsFirst).toBeGreaterThanOrEqual(1)
      expect(adapterCallsSecond).toBe(adapterCallsFirst)
      expect(recordsAfterSecond).toBe(recordsAfterFirst)
    })
  })
})
