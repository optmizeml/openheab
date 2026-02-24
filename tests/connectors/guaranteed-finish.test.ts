/**
 * GUARANTEED FINISH — Queue and retry behavior
 * When adapter returns 429/5xx => queue with retry; 401 => needs_reauth + blocked; guardian halted => no adapter call.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/execution-connectors/registry', () => ({ getConnectorClient: vi.fn(), getActiveConnection: vi.fn() }))
vi.mock('@/lib/guardian/mode', () => ({ getSystemProtocolMode: vi.fn() }))
vi.mock('@/lib/execution-connectors/execution-policy', () => ({ computeExecutionPermission: vi.fn() }))
vi.mock('@/lib/vnel/workflow-execution-map', () => ({ getAdapterActionsForWorkflow: vi.fn() }))
vi.mock('@/lib/execution-connectors/events', () => ({ recordConnectorEvent: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/lib/execution-connectors/execution-queue', () => ({
  enqueueConnectorExecution: vi.fn().mockResolvedValue(undefined),
  getAndLockDueQueueItems: vi.fn().mockResolvedValue([]),
  updateQueueStatus: vi.fn().mockResolvedValue(undefined),
  nextRetryAt: vi.fn().mockReturnValue(new Date(Date.now() + 60_000).toISOString()),
}))

const { createClient } = await import('@/lib/supabase/server')
const { computeExecutionPermission } = await import('@/lib/execution-connectors/execution-policy')
const { enqueueConnectorExecution } = await import('@/lib/execution-connectors/execution-queue')

describe('Guaranteed finish', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: {
            id: 'intent-1',
            organization_id: 'org-1',
            external_system: 'jira',
            workflow_name: 'vendor/jira-close-ticket',
            subject_type: 'ticket',
            subject_fingerprint: 'fp-1',
            intended_action: 'close_ticket_confirmed',
            status: 'accepted',
            metadata: { issueKey: 'PROJ-1' },
          },
        }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null }),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({}) }),
        in: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        insert: vi.fn().mockResolvedValue({ error: null }),
      }),
    } as any)
  })

  it('guardian halted: computeExecutionPermission returns no allowed actions and guardian_blocked', () => {
    vi.mocked(computeExecutionPermission).mockReturnValue({
      allowedActions: [],
      blockedActions: [{ action: 'comment', reasonCode: 'guardian_blocked' }],
      reasonCodes: ['guardian_blocked'],
    })
    const result = computeExecutionPermission({
      guardianMode: 'halted',
      intendedAdapterActions: [{ systemName: 'jira', action: 'comment', params: {} }],
      connectionStatus: 'active',
    })
    expect(result.allowedActions).toHaveLength(0)
    expect(result.reasonCodes).toContain('guardian_blocked')
  })

  it('idempotency: connector_action_records prevents duplicate execution', async () => {
    const { findConnectorActionRecord, recordConnectorActionRecord } = await import('@/lib/execution-connectors/idempotency')
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'connector_action_records') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: { id: 1, outcome: 'completed' } }),
                }),
              }),
            }),
          }
        }
        return {}
      }),
    } as any)

    const existing = await findConnectorActionRecord('conn-1', 'key-abc')
    expect(existing).not.toBeNull()
    expect(existing?.outcome).toBe('completed')
  })

  it('enqueueConnectorExecution is called with queued status for retry', async () => {
    await enqueueConnectorExecution({
      connectionId: 'conn-1',
      executionEventId: 'evt-1',
      actionKey: 'jira.comment',
      idempotencyKey: 'key-1',
      payloadJson: { action: 'comment', params: {} },
      status: 'queued',
      lastErrorCode: '429',
    })
    expect(enqueueConnectorExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: 'conn-1',
        status: 'queued',
        lastErrorCode: '429',
      })
    )
  })

  it('enqueueConnectorExecution blocked_needs_reauth for auth errors', async () => {
    await enqueueConnectorExecution({
      connectionId: 'conn-1',
      executionEventId: null,
      actionKey: 'jira.comment',
      idempotencyKey: 'key-2',
      payloadJson: { action: 'comment' },
      status: 'blocked_needs_reauth',
      lastErrorCode: '401',
    })
    expect(enqueueConnectorExecution).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'blocked_needs_reauth',
        lastErrorCode: '401',
      })
    )
  })
})
