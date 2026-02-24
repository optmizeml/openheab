/**
 * AOR — Role resolution: confirmer waits, executor attempts, observer records only.
 */

import { describe, it, expect, vi } from 'vitest'
import { resolveLocalRole } from '@/lib/coordination/role-resolver'
import { executorStability } from '@/lib/coordination/role-resolver'
import type { SupabaseClient } from '@supabase/supabase-js'

describe('coordination/aor/role-resolution', () => {
  it('confirmer gets wait_for_other when another org is executor', async () => {
    const supabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              order: vi.fn(() =>
                Promise.resolve({
                  data: [
                    { org_id_hash: 'other', role: 'executor', executions: 10, conflicts: 0 },
                    { org_id_hash: 'local', role: 'confirmer', executions: 2, conflicts: 0 },
                  ],
                })
              ),
            })),
          })),
        })),
      })),
    } as unknown as SupabaseClient

    const result = await resolveLocalRole(supabase, {
      subjectHash: 'subj',
      actionFamily: 'update_state',
      localOrgHash: 'local',
    })
    expect(result.localRole).toBe('confirmer')
    expect(result.recommendedBehavior).toBe('wait_for_other')
  })

  it('executor gets attempt_execution', async () => {
    const supabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              order: vi.fn(() =>
                Promise.resolve({
                  data: [
                    { org_id_hash: 'local', role: 'executor', executions: 10, conflicts: 0 },
                  ],
                })
              ),
            })),
          })),
        })),
      })),
    } as unknown as SupabaseClient

    const result = await resolveLocalRole(supabase, {
      subjectHash: 'subj',
      actionFamily: 'update_state',
      localOrgHash: 'local',
    })
    expect(result.localRole).toBe('executor')
    expect(result.recommendedBehavior).toBe('attempt_execution')
  })

  it('observer gets observe_only when synchronized and executor stable', async () => {
    const supabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              order: vi.fn(() =>
                Promise.resolve({
                  data: [
                    { org_id_hash: 'other', role: 'executor', executions: 20, conflicts: 0 },
                    { org_id_hash: 'local', role: 'observer', executions: 1, conflicts: 0 },
                  ],
                })
              ),
            })),
          })),
        })),
      })),
    } as unknown as SupabaseClient

    const result = await resolveLocalRole(supabase, {
      subjectHash: 'subj',
      actionFamily: 'update_state',
      localOrgHash: 'local',
      coordinationLevel: 'synchronized',
    })
    expect(result.recommendedBehavior).toBe('observe_only')
  })

  it('executor stability: high when >= 20 executions and rate < 0.05', () => {
    expect(executorStability(25, 1)).toBe('high')
    expect(executorStability(8, 1)).toBe('medium')
    expect(executorStability(5, 2)).toBe('low')
  })
})
