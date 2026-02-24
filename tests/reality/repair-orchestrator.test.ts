/**
 * Repair orchestrator: idempotency (same inputs => no duplicate enqueues)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { enqueueRepair } from '@/lib/reality/repair-orchestrator'
import type { DiffResult } from '@/lib/reality/diff-engine'

const noExisting = () => Promise.resolve({ data: null })
const chain = {
  select: () => ({
    eq: () => ({
      eq: () => ({ maybeSingle: noExisting }),
      maybeSingle: noExisting,
    }),
  }),
  insert: () => Promise.resolve({ error: null }),
}
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({ from: vi.fn(() => chain) })),
}))

describe('repair orchestrator idempotency', () => {
  const diffAllowed: DiffResult = {
    status: 'drift',
    repairAllowed: true,
    recommendedRepairPlane: 'browser',
    reason: 'state_mismatch',
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns same idempotency key for same inputs', async () => {
    const input = {
      organizationId: 'org-1',
      deviceId: 'dev-1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      diffResult: diffAllowed,
    }
    const a = await enqueueRepair(input)
    const b = await enqueueRepair(input)
    expect(a.idempotencyKey).toBe(b.idempotencyKey)
  })

  it('does not enqueue when repairAllowed is false', async () => {
    const result = await enqueueRepair({
      organizationId: 'org-1',
      deviceId: 'dev-1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      diffResult: { status: 'aligned', repairAllowed: false, recommendedRepairPlane: null },
    })
    expect(result.enqueued).toBe(false)
    expect(result.plane).toBeNull()
  })
})
