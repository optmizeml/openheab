/**
 * Tests for SLO Error Budget System (v1.10.1)
 * 
 * Tests SLO breach detection and autopilot auto-disable.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  recordExecutionOutcome,
  getErrorBudget,
  isExecutionWithinSLO,
  shouldDisableAutopilotForSLO,
} from '@/lib/execution/slo'
import { createServiceClient } from '@/lib/supabase/service'

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(),
}))

describe('SLO Error Budget System', () => {
  const mockSupabase = {
    from: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(createServiceClient).mockReturnValue(mockSupabase as any)
  })

  it('records successful execution outcome', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data: null }), // No existing record
        }),
      }),
    })
    const insertMock = vi.fn().mockResolvedValue({ error: null })
    mockSupabase.from = vi.fn().mockReturnValue({
      select: selectMock,
      insert: insertMock,
    })

    await recordExecutionOutcome('org-123', true)

    expect(insertMock).toHaveBeenCalled()
    const insertCall = insertMock.mock.calls[0][0]
    expect(insertCall.total_executions).toBe(1)
    expect(insertCall.failed_executions).toBe(0)
  })

  it('records failed execution outcome', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data: null }),
        }),
      }),
    })
    const insertMock = vi.fn().mockResolvedValue({ error: null })
    mockSupabase.from = vi.fn().mockReturnValue({
      select: selectMock,
      insert: insertMock,
    })

    await recordExecutionOutcome('org-123', false)

    expect(insertMock).toHaveBeenCalled()
    const insertCall = insertMock.mock.calls[0][0]
    expect(insertCall.total_executions).toBe(1)
    expect(insertCall.failed_executions).toBe(1)
  })

  it('updates existing budget record', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: 'budget-id',
              total_executions: 100,
              failed_executions: 1,
              error_budget_remaining: 0.99,
              slo_target: 0.995,
            },
          }),
        }),
      }),
    })
    const updateMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({
      select: selectMock,
      update: updateMock,
    })

    await recordExecutionOutcome('org-123', false)

    expect(updateMock).toHaveBeenCalled()
    const updateCall = updateMock.mock.calls[0][0]
    expect(updateCall.total_executions).toBe(101)
    expect(updateCall.failed_executions).toBe(2)
  })

  it('returns error budget for organization', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              error_budget_remaining: 0.5,
              slo_target: 0.995,
              total_executions: 1000,
              failed_executions: 10,
            },
          }),
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const budget = await getErrorBudget('org-123')

    expect(budget).toEqual({
      error_budget_remaining: 0.5,
      slo_target: 0.995,
      total_executions: 1000,
      failed_executions: 10,
      failure_rate: 0.01,
    })
  })

  it('returns null if no budget record exists', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data: null }),
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const budget = await getErrorBudget('org-123')
    expect(budget).toBeNull()
  })

  it('returns true if execution is within SLO', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              error_budget_remaining: 0.5,
              slo_target: 0.995,
              total_executions: 1000,
              failed_executions: 10,
            },
          }),
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const result = await isExecutionWithinSLO('org-123')
    expect(result).toBe(true)
  })

  it('returns false if error budget is exhausted', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              error_budget_remaining: 0,
              slo_target: 0.995,
              total_executions: 1000,
              failed_executions: 10,
            },
          }),
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const result = await isExecutionWithinSLO('org-123')
    expect(result).toBe(false)
  })

  it('returns true if no budget record exists (assume within SLO)', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data: null }),
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const result = await isExecutionWithinSLO('org-123')
    expect(result).toBe(true)
  })

  it('should disable autopilot when error budget exhausted', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              error_budget_remaining: 0,
              slo_target: 0.995,
              total_executions: 1000,
              failed_executions: 10,
            },
          }),
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const result = await shouldDisableAutopilotForSLO('org-123')
    expect(result).toBe(true)
  })

  it('should disable autopilot when failure rate exceeds threshold', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              error_budget_remaining: 0.1,
              slo_target: 0.995, // 0.5% failure threshold
              total_executions: 1000,
              failed_executions: 10, // 1% failure rate > 0.5% threshold
            },
          }),
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const result = await shouldDisableAutopilotForSLO('org-123')
    expect(result).toBe(true)
  })

  it('should not disable autopilot when within SLO', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              error_budget_remaining: 0.8,
              slo_target: 0.995,
              total_executions: 1000,
              failed_executions: 1, // 0.1% failure rate < 0.5% threshold
            },
          }),
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const result = await shouldDisableAutopilotForSLO('org-123')
    expect(result).toBe(false)
  })
})
