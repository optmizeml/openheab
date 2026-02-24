/**
 * ICIN — Autopilot delays when conflict probability high.
 */

import { describe, it, expect, vi } from 'vitest'
import { evaluatePreflightNegotiation } from '@/lib/coordination/intent-negotiator'
import type { SupabaseClient } from '@supabase/supabase-js'

describe('coordination/ic-in/autopilot-integration', () => {
  it('returns shouldDelay when conflict probability is high (observed + reservations)', async () => {
    const supabase = {
      from: vi.fn((table: string) => {
        if (table === 'public_intents') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                gt: vi.fn(() => ({
                  not: vi.fn(() =>
                    Promise.resolve({
                      data: [
                        { org_id_hash: 'other1', intent_type: 'update_state', action_key: 'update_state' },
                        { org_id_hash: 'other2', intent_type: 'update_state', action_key: 'repair_drift' },
                      ],
                    })
                  ),
                })),
              })),
            })),
          }
        }
        if (table === 'intent_reservations') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                gt: vi.fn(() =>
                  Promise.resolve({
                    data: [
                      { org_id_hash: 'other1', expires_at: new Date(Date.now() + 120000).toISOString() },
                    ],
                  })
                ),
              })),
            })),
          }
        }
        return { select: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ data: [] })) })) }
      }),
    } as unknown as SupabaseClient

    const decision = await evaluatePreflightNegotiation(supabase, {
      subjectHash: 'subj',
      canonicalIntentHash: 'intent',
      localOrgHash: 'local',
      localBehaviorMode: 'assist',
      coordinationLevel: 'observed',
      localConfidence: 0.6,
      intentType: 'update_state',
      actionKey: 'repair_drift',
    })

    expect(decision.shouldDelay).toBe(true)
    expect(decision.waitMs).toBeGreaterThan(0)
  })
})
