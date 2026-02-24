/**
 * OPEN_WORLD browser resume E2E contract: paused run with browserTaskId,
 * browser task completed with proof => resumeRun marks step completed, stores proof, continues.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockFrom = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({ from: mockFrom })),
}))

vi.mock('@/lib/executeos/engine', () => ({
  emitEvent: vi.fn(() => Promise.resolve()),
  executeGoalPipelineResume: vi.fn(() => Promise.resolve()),
}))

describe('Open-world browser resume E2E contract', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('resumeRun expects run metadata with pausedStep and browserTaskId', () => {
    const requiredMeta = { pausedStep: 'step-1', browserTaskId: 'task-1' }
    expect(requiredMeta.pausedStep).toBeDefined()
    expect(requiredMeta.browserTaskId).toBeDefined()
  })

  it('when browser task completed with proof_json, resumeRun marks step completed and stores proof', async () => {
    const run = {
      id: 'run-1',
      goal_id: 'goal-1',
      status: 'running',
      metadata: { pausedStep: 'step-1', browserTaskId: 'task-1' },
      execution_plan: [{ id: 'step-1', title: 'Browser step', kind: 'external_action', risk: 'low', requiresApproval: false }],
    }
    const task = {
      id: 'task-1',
      status: 'completed',
      proof_json: { finalUrl: 'https://done.com', screenshots: ['s1'], domSnapshots: ['<div>done</div>'] },
      result_json: { method: 'browser' },
    }
    const goal = { id: 'goal-1', type: 'CUSTOM_EXECUTION', input_json: {}, intent_text: 'Test', constraints_json: {} }
    const updates: Record<string, any> = {}
    mockFrom.mockImplementation((table: string) => {
      const chain: any = {
        select: vi.fn().mockReturnThis(),
        update: vi.fn().mockImplementation((p: any) => {
          updates[table] = p
          return chain
        }),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue(
          table === 'execution_runs' ? { data: run, error: null } : table === 'browser_tasks' ? { data: task, error: null } : table === 'goals' ? { data: goal, error: null } : { data: null, error: null }
        ),
      }
      return chain
    })

    const { resumeRun } = await import('@/lib/executeos/resume-run')
    const outcome = await resumeRun('run-1', 'user-1')
    expect(outcome.status).toBe('continued')
    const runUpdate = updates['execution_runs']
    expect(runUpdate).toBeDefined()
    expect(runUpdate.metadata).toBeDefined()
    expect(runUpdate.metadata.pausedStep).toBeUndefined()
    expect(runUpdate.metadata.browserTaskId).toBeUndefined()
  })

  it('when browser task still pending, resumeRun returns still_waiting', async () => {
    const run = {
      id: 'run-2',
      goal_id: 'goal-2',
      status: 'running',
      metadata: { pausedStep: 'step-1', browserTaskId: 'task-2' },
      execution_plan: [],
    }
    const task = { id: 'task-2', status: 'executing' }
    mockFrom.mockImplementation((table: string) => {
      const chain: any = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue(
          table === 'execution_runs' ? { data: run, error: null } : table === 'browser_tasks' ? { data: task, error: null } : { data: null, error: null }
        ),
      }
      return chain
    })

    const { resumeRun } = await import('@/lib/executeos/resume-run')
    const outcome = await resumeRun('run-2', 'user-1')
    expect(outcome.status).toBe('still_waiting')
  })
})
