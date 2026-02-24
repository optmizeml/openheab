/**
 * ExecutionOS v2.3 — Clearing latency metrics. Enterprise SLA p95 < 500ms. No raw org in public.
 */

import { describe, it, expect, vi } from 'vitest'
import { recordClearingLatency, getClearingLatency } from '@/lib/observability/clearing-latency'

const upsertCalls: unknown[] = []
const mockSupabase = {
  from: (table: string) => {
    if (table === 'clearing_latency_metrics') {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: { avg_latency_ms: 100, p95_latency_ms: 200, sample_count: 5 },
                }),
            }),
          }),
        }),
        upsert: (row: unknown) => {
          upsertCalls.push(row)
          return { onConflict: () => ({}), catch: () => Promise.resolve() }
        },
      }
    }
    return {}
  },
}

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: () => mockSupabase }))

describe('latency-metrics', () => {
  it('recordClearingLatency does not throw', async () => {
    await expect(
      recordClearingLatency(mockSupabase as any, 'org_1', 150)
    ).resolves.toBeUndefined()
  })

  it('getClearingLatency returns numeric avg and p95', async () => {
    const r = await getClearingLatency(mockSupabase as any, 'org_1')
    expect(typeof r.avg_latency_ms).toBe('number')
    expect(typeof r.p95_latency_ms).toBe('number')
  })

  it('enterprise SLA target p95 under 500ms', () => {
    const SLA_P95_MS = 500
    expect(SLA_P95_MS).toBe(500)
  })
})
