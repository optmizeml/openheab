/**
 * CODC — Systems eventually proceed (no deadlock)
 */

import { describe, it, expect, vi } from 'vitest'
import { evaluateCrossOrgCoordination } from '@/lib/coordination/cross-org-evaluator'
import type { SupabaseClient } from '@supabase/supabase-js'

describe('coordination/no-deadlock', () => {
  it('never blocks forever — always provides retry window', async () => {
    const mockSupabase = {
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
              eq: vi.fn(() => ({
                neq: vi.fn(() => ({
                  maybeSingle: vi.fn(() =>
                    Promise.resolve({
                      data: [
                        {
                          behavior_mode_snapshot: 'rely',
                          last_conflict_at: new Date().toISOString(),
                          last_confirmation_at: null,
                          confidence_score: 0.3,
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

    const result = await evaluateCrossOrgCoordination(mockSupabase, 'org1', 'ticket', 'fp1')

    // Even when delaying, must provide retry window
    if (result.shouldDelayExecution) {
      expect(result.recommendedWaitMs).toBeGreaterThan(0)
      expect(result.recommendedWaitMs).toBeLessThanOrEqual(10 * 60 * 1000) // Max 10 minutes
    }
  })

  it('isolated subjects proceed immediately', async () => {
    const mockSupabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(() =>
              Promise.resolve({
                data: {
                  coordination_level: 'isolated',
                  org_count: 1,
                },
              })
            ),
          })),
        })),
      })),
    } as unknown as SupabaseClient

    const result = await evaluateCrossOrgCoordination(mockSupabase, 'org1', 'ticket', 'fp1')

    expect(result.shouldDelayExecution).toBe(false)
    expect(result.safeToProceed).toBe(true)
    expect(result.recommendedWaitMs).toBe(0)
  })
})
