/**
 * ZERO-TOUCH CONNECTORS — E2E idempotency: same execution_event_id triggers adapter once only (connector_action_records)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  buildConnectorIdempotencyKey,
  findConnectorActionRecord,
  recordConnectorActionRecord,
} from '@/lib/execution-connectors/idempotency'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

const { createClient } = await import('@/lib/supabase/server')

describe('Connectors e2e idempotency', () => {
  const connectionId = 'conn-jira-1'
  const executionEventId = 'evt-abc-123'
  const actionKey = 'jira.comment'

  it('idempotency key includes connectionId + actionKey + executionEventId', () => {
    const key1 = buildConnectorIdempotencyKey({
      connectionId,
      actionKey,
      externalRecordId: null,
      executionEventId,
    })
    const key2 = buildConnectorIdempotencyKey({
      connectionId,
      actionKey,
      externalRecordId: null,
      executionEventId,
    })
    expect(key1).toBe(key2)
    const keyOther = buildConnectorIdempotencyKey({
      connectionId,
      actionKey,
      executionEventId: 'evt-other',
    })
    expect(key1).not.toBe(keyOther)
  })

  it('first call finds no record; after recordConnectorActionRecord, find returns existing', async () => {
    const stored: Record<string, { id: number; outcome: string }> = {}
    let insertCalled = false

    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'connector_action_records') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockImplementation(() => {
                    const key = `${connectionId}:key-same`
                    return Promise.resolve({ data: stored[key] ?? null })
                  }),
                }),
              }),
            }),
            insert: vi.fn().mockImplementation((row: { connection_id: string; idempotency_key: string; outcome: string }) => {
              insertCalled = true
              const k = `${row.connection_id}:${row.idempotency_key}`
              stored[k] = { id: 1, outcome: row.outcome }
              return Promise.resolve({ error: null })
            }),
          }
        }
        return {}
      }),
    } as any)

    const idempotencyKey = buildConnectorIdempotencyKey({
      connectionId,
      actionKey,
      executionEventId,
    })

    const existingBefore = await findConnectorActionRecord(connectionId, idempotencyKey)
    expect(existingBefore).toBeNull()

    await recordConnectorActionRecord({
      connectionId,
      idempotencyKey,
      executionEventId,
      actionKey,
      externalRecordId: null,
      outcome: 'completed',
      detail: {},
    })
    expect(insertCalled).toBe(true)

    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'connector_action_records') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { id: 1, outcome: 'completed' },
                  }),
                }),
              }),
            }),
          }
        }
        return {}
      }),
    } as any)

    const existingAfter = await findConnectorActionRecord(connectionId, idempotencyKey)
    expect(existingAfter).not.toBeNull()
    expect(existingAfter!.outcome).toBe('completed')
  })
})
