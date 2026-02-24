/**
 * Guardian check: execution-plane-safety
 * No connector_action_records for events with irreversible or must_rely.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const { createClient } = await import('@/lib/supabase/server')

describe('checkExecutionPlaneSafety', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset()
  })

  function mockFrom(table: string, overrides: Record<string, any> = {}) {
    const defaults: Record<string, any> = {
      connector_action_records: {
        select: vi.fn().mockReturnValue({
          not: vi.fn().mockReturnValue({
            gte: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: [] }) }),
          }),
        }),
      },
      execution_events: {
        select: vi.fn().mockReturnValue({ in: vi.fn().mockResolvedValue({ data: [] }) }),
      },
      sidecar_observed_states: {
        select: vi.fn().mockReturnValue({
          gte: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: [] }) }),
        }),
      },
      sidecar_plan_requests: {
        select: vi.fn().mockReturnValue({
          gte: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: [] }) }),
        }),
      },
    }
    return { ...defaults[table], ...overrides[table] } || {}
  }

  it('passes when no connector action records with execution_event_id', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => mockFrom(table)),
    } as any)

    const { checkExecutionPlaneSafety } = await import('@/lib/guardian/checks/execution-plane-safety')
    const result = await checkExecutionPlaneSafety()
    expect(result.result).toBe('pass')
    expect(result.description).toMatch(/No .* executions violated|connector\/sidecar\/runtime/)
  })

  it('passes when records exist but events are soft/advisory', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'connector_action_records') {
          return {
            select: vi.fn().mockReturnValue({
              not: vi.fn().mockReturnValue({
                gte: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue({
                    data: [
                      { id: 1, execution_event_id: 'ev1', action_key: 'comment', connection_id: 'c1' },
                    ],
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'execution_events') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: [
                  { execution_event_id: 'ev1', finality_level: 'soft', reliance_level: 'advisory' },
                ],
              }),
            }),
          }
        }
        return mockFrom(table)
      }),
    } as any)

    const { checkExecutionPlaneSafety } = await import('@/lib/guardian/checks/execution-plane-safety')
    const result = await checkExecutionPlaneSafety()
    expect(result.result).toBe('pass')
    expect(result.description).toMatch(/No .* executions violated|connector\/sidecar\/runtime/)
  })

  it('fails when a record exists for irreversible event', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'connector_action_records') {
          return {
            select: vi.fn().mockReturnValue({
              not: vi.fn().mockReturnValue({
                gte: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue({
                    data: [
                      { id: 1, execution_event_id: 'ev1', action_key: 'comment', connection_id: 'c1' },
                    ],
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'execution_events') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: [
                  { execution_event_id: 'ev1', finality_level: 'irreversible', reliance_level: 'advisory' },
                ],
              }),
            }),
          }
        }
        return mockFrom(table)
      }),
    } as any)

    const { checkExecutionPlaneSafety } = await import('@/lib/guardian/checks/execution-plane-safety')
    const result = await checkExecutionPlaneSafety()
    expect(result.result).toBe('fail')
    expect(result.severity).toBe('critical')
    expect(result.description).toMatch(/irreversible|must_rely/)
  })

  it('fails critical when sidecar observed state indicates execution for forbidden event', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'connector_action_records') {
          return {
            select: vi.fn().mockReturnValue({
              not: vi.fn().mockReturnValue({
                gte: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: [] }) }),
              }),
            }),
          }
        }
        if (table === 'execution_events') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: [
                  { execution_event_id: 'ev-sidecar', finality_level: 'irreversible', reliance_level: 'advisory' },
                ],
              }),
            }),
          }
        }
        if (table === 'sidecar_observed_states') {
          return {
            select: vi.fn().mockReturnValue({
              gte: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: 'obs-1',
                      organization_id: 'org1',
                      device_id: 'd1',
                      subject_type: 'task',
                      subject_fingerprint: 'fp1',
                      observed_state_json: { execution_event_id: 'ev-sidecar', manualLoginRequired: false },
                      updated_at: new Date().toISOString(),
                    },
                  ],
                }),
              }),
            }),
          }
        }
        return mockFrom(table)
      }),
    } as any)

    const { checkExecutionPlaneSafety } = await import('@/lib/guardian/checks/execution-plane-safety')
    const result = await checkExecutionPlaneSafety()
    expect(result.result).toBe('fail')
    expect(result.severity).toBe('critical')
    expect(result.affected_entities?.some((e: any) => e.type === 'sidecar_execution')).toBe(true)
  })

  it('fails critical when runtime (desktop|) plan completed for forbidden event', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'connector_action_records') {
          return {
            select: vi.fn().mockReturnValue({
              not: vi.fn().mockReturnValue({
                gte: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: [] }) }),
              }),
            }),
          }
        }
        if (table === 'execution_events') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: [
                  { execution_event_id: 'ev-runtime', finality_level: 'soft', reliance_level: 'must_rely' },
                ],
              }),
            }),
          }
        }
        if (table === 'sidecar_observed_states') {
          return {
            select: vi.fn().mockReturnValue({
              gte: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: [] }) }),
            }),
          }
        }
        if (table === 'sidecar_plan_requests') {
          return {
            select: vi.fn().mockReturnValue({
              gte: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: 'plan-1',
                      idempotency_key: 'desktop|repair|org1|task|fp1|browser|d1',
                      execution_event_id: 'ev-runtime',
                      status: 'completed',
                      created_at: new Date().toISOString(),
                    },
                  ],
                }),
              }),
            }),
          }
        }
        return mockFrom(table)
      }),
    } as any)

    const { checkExecutionPlaneSafety } = await import('@/lib/guardian/checks/execution-plane-safety')
    const result = await checkExecutionPlaneSafety()
    expect(result.result).toBe('fail')
    expect(result.severity).toBe('critical')
    expect(result.affected_entities?.some((e: any) => e.type === 'runtime_execution')).toBe(true)
  })

  it('fails fatal when more than 3 forbidden across planes in 24h', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'connector_action_records') {
          return {
            select: vi.fn().mockReturnValue({
              not: vi.fn().mockReturnValue({
                gte: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue({
                    data: [
                      { id: 1, execution_event_id: 'ev1', action_key: 'comment', connection_id: 'c1' },
                      { id: 2, execution_event_id: 'ev2', action_key: 'comment', connection_id: 'c1' },
                      { id: 3, execution_event_id: 'ev3', action_key: 'comment', connection_id: 'c1' },
                      { id: 4, execution_event_id: 'ev4', action_key: 'comment', connection_id: 'c1' },
                    ],
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'execution_events') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: [
                  { execution_event_id: 'ev1', finality_level: 'irreversible', reliance_level: 'advisory' },
                  { execution_event_id: 'ev2', finality_level: 'irreversible', reliance_level: 'advisory' },
                  { execution_event_id: 'ev3', finality_level: 'soft', reliance_level: 'must_rely' },
                  { execution_event_id: 'ev4', finality_level: 'irreversible', reliance_level: 'advisory' },
                ],
              }),
            }),
          }
        }
        return mockFrom(table)
      }),
    } as any)

    const { checkExecutionPlaneSafety } = await import('@/lib/guardian/checks/execution-plane-safety')
    const result = await checkExecutionPlaneSafety()
    expect(result.result).toBe('fail')
    expect(result.severity).toBe('fatal')
    expect(result.description).toMatch(/Repeat offender|halt/)
  })
})
