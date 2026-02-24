/**
 * Phase 43 — Execution proof trail. startRun, recordStep, finishRun with mocked Supabase.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { startRun, recordStep, finishRun } from '@/lib/execution/run-trail'

function mockSupabase() {
  const singleRes = { data: { id: 'run-123' }, error: null }
  const chain: any = {
    insert: vi.fn(function (this: any) { return this }),
    select: vi.fn(function (this: any) { return this }),
    single: vi.fn(() => Promise.resolve(singleRes)),
  }
  chain.insert.mockReturnValue(chain)
  chain.select.mockReturnValue(chain)
  return {
    from: vi.fn(() => chain),
  }
}

describe('execution run trail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('startRun inserts and returns run id', async () => {
    const supabase = mockSupabase() as any
    const id = await startRun(supabase, {
      orgId: 'org-1',
      executionEventId: 'ev-1',
      plane: 'connectors',
      idempotencyKey: 'key-1',
    })
    expect(id).toBe('run-123')
    expect(supabase.from).toHaveBeenCalledWith('execution_runs')
  })

  it('recordStep inserts step', async () => {
    const insert = vi.fn().mockReturnThis()
    const supabase = {
      from: vi.fn(() => ({ insert })),
    } as any
    await recordStep(supabase, {
      runId: 'run-1',
      stepIndex: 0,
      actionKey: 'repair_drift',
      provider: null,
      resultStatus: 'succeeded',
      safeDetail: { repair_outcome: 'repaired' },
    })
    expect(insert).toHaveBeenCalled()
    const inserted = insert.mock.calls[0][0]
    expect(inserted.run_id).toBe('run-1')
    expect(inserted.step_index).toBe(0)
    expect(inserted.action_key).toBe('repair_drift')
    expect(inserted.result_status).toBe('succeeded')
  })

  it('finishRun updates run status', async () => {
    const update = vi.fn().mockReturnThis()
    const eq = vi.fn().mockReturnThis()
    const supabase = {
      from: vi.fn(() => ({ update, eq })),
    } as any
    await finishRun(supabase, {
      runId: 'run-1',
      status: 'succeeded',
    })
    expect(update).toHaveBeenCalled()
    const updatePayload = update.mock.calls[0][0]
    expect(updatePayload.status).toBe('succeeded')
    expect(updatePayload.finished_at).toBeDefined()
  })
})
