/**
 * CODC — Conflicting systems delay execution
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { evaluateCrossOrgCoordination } from '@/lib/coordination/cross-org-evaluator'
import type { SupabaseClient } from '@supabase/supabase-js'

const mockSupabase = {
  from: vi.fn(() => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        maybeSingle: vi.fn(() => Promise.resolve({ data: null })),
        neq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve({ data: null })),
        })),
      })),
    })),
  })),
} as unknown as SupabaseClient

describe('coordination/multi-org-delay', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('delays when recent conflict detected', async () => {
    const now = Date.now()
    const recentConflictTime = new Date(now - 2 * 60 * 1000).toISOString() // 2 minutes ago

    const mockSupabaseWithConflict = {
      from: vi.fn((table: string) => {
        if (table === 'cross_org_subjects') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: vi.fn(() =>
                  Promise.resolve({
                    data: {
                      coordination_level: 'observed',
                      org_count: 2,
                      recent_confirmation_count: 0,
                      recent_conflict_count: 1,
                    },
                  })
                ),
              })),
            })),
          }
        }
        if (table === 'cross_org_participants') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() =>
                Promise.resolve({
                  data: [
                    {
                      organization_id_hash: 'other-org-hash',
                      behavior_mode_snapshot: 'rely',
                      last_conflict_at: recentConflictTime,
                      last_confirmation_at: null,
                      confidence_score: 0.3,
                    },
                  ],
                })
              ),
            })),
          }
        }
        return { select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: vi.fn(() => Promise.resolve({ data: null })) })) })) }
      }),
    } as unknown as SupabaseClient

    const result = await evaluateCrossOrgCoordination(
      mockSupabaseWithConflict,
      'org1',
      'ticket',
      'fp1'
    )

    expect(result.shouldDelayExecution).toBe(true)
    expect(result.safeToProceed).toBe(false)
    expect(result.recommendedWaitMs).toBeGreaterThan(0)
    expect(result.recommendedWaitMs).toBeLessThanOrEqual(10 * 60 * 1000) // Max 10 minutes
    expect(result.coordinationReasonCode).toBe('recent_conflict')
  })

  it('proceeds when no conflicts and confirmations present', async () => {
    const now = Date.now()
    const recentConfirmTime = new Date(now - 1 * 60 * 60 * 1000).toISOString() // 1 hour ago

    const mockSupabaseWithConfirmations = {
      from: vi.fn((table: string) => {
        if (table === 'cross_org_subjects') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: vi.fn(() =>
                  Promise.resolve({
                    data: {
                      coordination_level: 'aligned',
                      org_count: 2,
                      recent_confirmation_count: 3,
                      recent_conflict_count: 0,
                    },
                  })
                ),
              })),
            })),
          }
        }
        if (table === 'cross_org_participants') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                neq: vi.fn(() => ({
                  maybeSingle: vi.fn(() =>
                    Promise.resolve({
                      data: [
                        {
                          behavior_mode_snapshot: 'rely',
                          last_conflict_at: null,
                          last_confirmation_at: recentConfirmTime,
                          confidence_score: 0.8,
                        },
                      ],
                    })
                  ),
                })),
              })),
            })),
          }
        }
        return { select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: vi.fn(() => Promise.resolve({ data: null })) })) })) }
      }),
    } as unknown as SupabaseClient

    vi.mock('@/lib/compatibility/compute', () => ({
      computeCompatibilityContract: vi.fn(() => Promise.resolve({ behavior_mode: 'rely' })),
    }))

    const result = await evaluateCrossOrgCoordination(
      mockSupabaseWithConfirmations,
      'org1',
      'ticket',
      'fp1'
    )

    expect(result.shouldDelayExecution).toBe(false)
    expect(result.safeToProceed).toBe(true)
  })
})
