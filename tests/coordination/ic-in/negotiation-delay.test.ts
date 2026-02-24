/**
 * ICIN — Negotiation: observed + reservation => delay; synchronized + low conflict => proceed.
 */

import { describe, it, expect, vi } from 'vitest'
import { evaluatePreflightNegotiation } from '@/lib/coordination/intent-negotiator'
import type { SupabaseClient } from '@supabase/supabase-js'

describe('coordination/ic-in/negotiation-delay', () => {
  it('delays when observed + other reservation exists', async () => {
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
                        { org_id_hash: 'other', intent_type: 'update_state', action_key: 'repair_drift' },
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
                    data: [{ org_id_hash: 'other', expires_at: new Date(Date.now() + 60000).toISOString() }],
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
      subjectHash: 'a'.repeat(64),
      canonicalIntentHash: 'b'.repeat(64),
      localOrgHash: 'local',
      localBehaviorMode: 'assist',
      coordinationLevel: 'observed',
      localConfidence: 0.7,
      intentType: 'update_state',
      actionKey: 'repair_drift',
    })

    expect(decision.shouldDelay).toBe(true)
    expect(decision.waitMs).toBeGreaterThan(0)
  })

  it('proceeds when synchronized + low conflict', async () => {
    const supabase = {
      from: vi.fn((table: string) => {
        if (table === 'public_intents') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                gt: vi.fn(() => ({
                  not: vi.fn(() => Promise.resolve({ data: [] })),
                })),
              })),
            })),
          }
        }
        if (table === 'intent_reservations') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                gt: vi.fn(() => Promise.resolve({ data: [] })),
              })),
            })),
          }
        }
        return { select: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ data: [] })) })) }
      }),
    } as unknown as SupabaseClient

    const decision = await evaluatePreflightNegotiation(supabase, {
      subjectHash: 'a'.repeat(64),
      canonicalIntentHash: 'b'.repeat(64),
      localOrgHash: 'local',
      localBehaviorMode: 'delegate',
      coordinationLevel: 'synchronized',
      localConfidence: 0.8,
      intentType: 'update_state',
      actionKey: 'comment',
    })

    expect(decision.proceed).toBe(true)
    expect(decision.shouldDelay).toBe(false)
  })
})
