/**
 * Ambient Attention Engine — tests.
 * Observation stored, score computed, intent created above threshold, no intent below threshold.
 */

import { describe, it, expect, vi } from 'vitest'

const createIntentMock = vi.hoisted(() => vi.fn(() => Promise.resolve({ id: 'intent-1' })))
const recordFeedMock = vi.hoisted(() =>
  vi.fn(() => Promise.resolve({ eventId: 'ev-1', undoUntil: null, undoToken: null }))
)
vi.mock('@/lib/intent/resolution-engine', () => ({ createOperationalIntent: createIntentMock }))
vi.mock('@/lib/execution/feed-writer', () => ({ recordFeedEvent: recordFeedMock }))

describe('Ambient Attention Engine', () => {
  describe('writeObservation', () => {
    it('stores observation with correct shape', async () => {
      const insertPayload: Record<string, unknown>[] = []
      const chain = {
        from: vi.fn(function (this: any) {
          return this
        }),
        insert: vi.fn(function (this: any, p: Record<string, unknown>) {
          insertPayload.push(p)
          return Promise.resolve({ data: { id: 'obs-1' }, error: null })
        }),
      }
      const supabase = { from: vi.fn(() => chain) } as any

      const { writeObservation } = await import('@/lib/attention/observers')
      await writeObservation(supabase, {
        organizationId: 'org-1',
        sourceType: 'connector',
        subjectType: 'task',
        subjectFingerprint: 'fp-1',
        observationType: 'repeated_failures',
        observationStrength: 0.6,
        details: { count: 2 },
      })

      expect(supabase.from).toHaveBeenCalledWith('attention_observations')
      expect(insertPayload).toHaveLength(1)
      expect(insertPayload[0]).toMatchObject({
        organization_id: 'org-1',
        source_type: 'connector',
        subject_type: 'task',
        subject_fingerprint: 'fp-1',
        observation_type: 'repeated_failures',
        observation_strength: 0.6,
        details: { count: 2 },
      })
    })

    it('clamps observation_strength to 0-1', async () => {
      const insertPayload: Record<string, unknown>[] = []
      const chain = {
        from: vi.fn(function (this: any) { return this }),
        insert: vi.fn(function (this: any, p: Record<string, unknown>) {
          insertPayload.push(p)
          return Promise.resolve({ data: {}, error: null })
        }),
      }
      const supabase = { from: vi.fn(() => chain) } as any

      const { writeObservation } = await import('@/lib/attention/observers')
      await writeObservation(supabase, {
        organizationId: 'org-1',
        sourceType: 'sidecar',
        observationType: 'user_correction',
        observationStrength: 1.5,
      })

      expect((insertPayload[0] as any).observation_strength).toBe(1)
    })
  })

  describe('processAttentionQueue', () => {
    it('does not create intent when no unprocessed observations', async () => {
      const supabase = {
        from: vi.fn(() => ({
          select: vi.fn(() => ({ eq: vi.fn(() => ({ is: vi.fn(() => ({ order: vi.fn(() => ({
            then: vi.fn((resolve: (v: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)),
            catch: vi.fn(() => Promise.resolve({ data: [], error: null })),
          })) })) })) })),
        })),
      } as any

      const { processAttentionQueue } = await import('@/lib/attention/reasoner')
      const result = await processAttentionQueue(supabase, 'org-1')

      expect(result.processed).toBe(0)
      expect(result.intentsCreated).toBe(0)
    })

    it('creates intent when score above threshold', async () => {
      createIntentMock.mockClear()
      recordFeedMock.mockClear()

      const observations = [
        {
          id: 'obs-1',
          source_type: 'connector',
          subject_type: 'task',
          subject_fingerprint: 'fp-1',
          observation_type: 'manual_login_required',
          observation_strength: 0.8,
          details: {},
        },
      ]
      const chain: any = {
        select: vi.fn(() => chain),
        eq: vi.fn(() => chain),
        is: vi.fn(() => chain),
        order: vi.fn(() => chain),
        update: vi.fn(() => chain),
        in: vi.fn(() => chain),
        then: vi.fn((resolve: (v: any) => void) => Promise.resolve({ data: observations, error: null }).then(resolve)),
        catch: vi.fn(() => Promise.resolve({ data: null, error: null })),
      }
      const supabase = { from: vi.fn(() => chain) } as any

      const { processAttentionQueue } = await import('@/lib/attention/reasoner')
      const result = await processAttentionQueue(supabase, 'org-1')

      expect(result.processed).toBe(1)
      expect(result.intentsCreated).toBe(1)
      expect(createIntentMock).toHaveBeenCalledWith(
        supabase,
        expect.objectContaining({
          organizationId: 'org-1',
          subjectType: 'task',
          subjectFingerprint: 'fp-1',
          desiredState: 'maintain_session',
          createdVia: 'api',
          isProactive: true,
        })
      )
      expect(recordFeedMock).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ status: 'info', humanSummary: 'System noticed repeated manual steps.' })
      )
    })

    it('does not create intent when score below threshold', async () => {
      createIntentMock.mockClear()

      const observations = [
        {
          id: 'obs-1',
          source_type: 'connector',
          subject_type: 'task',
          subject_fingerprint: 'fp-1',
          observation_type: 'retries_high',
          observation_strength: 0.1,
          details: {},
        },
      ]
      const chain: any = {
        select: vi.fn(() => chain),
        eq: vi.fn(() => chain),
        is: vi.fn(() => chain),
        order: vi.fn(() => chain),
        update: vi.fn(() => chain),
        in: vi.fn(() => chain),
        then: vi.fn((resolve: (v: any) => void) => Promise.resolve({ data: observations, error: null }).then(resolve)),
        catch: vi.fn(() => Promise.resolve({ data: null, error: null })),
      }
      const supabase = { from: vi.fn(() => chain) } as any

      const { processAttentionQueue } = await import('@/lib/attention/reasoner')
      const result = await processAttentionQueue(supabase, 'org-1')

      expect(result.processed).toBe(1)
      expect(result.intentsCreated).toBe(0)
      expect(createIntentMock).not.toHaveBeenCalled()
    })
  })
})
