/**
 * PDL — Reference observations tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createChain } from '@/tests/helpers/supabase-mock'
import { recordReferenceObservation, getObservationCount } from '@/lib/reference/observations'

describe('Reference observations', () => {
  let supabase: ReturnType<typeof createChain>

  beforeEach(() => {
    supabase = createChain()
  })

  it('records reference observation', async () => {
    await recordReferenceObservation(supabase, {
      observerOrgId: 'org-1',
      sourceOrgId: 'org-2',
      executionEventId: '20240101-120000-ABCD',
      channelType: 'web',
    })

    const insert = supabase.from('reference_observations').insert.mock.calls[0]
    expect(insert[0]).toMatchObject({
      observer_org_id: 'org-1',
      source_org_id: 'org-2',
      execution_event_id: '20240101-120000-ABCD',
      channel_type: 'web',
    })
  })

  it('updates last_seen_at for existing observation', async () => {
    supabase.from('reference_observations').select.mockResolvedValue({
      data: [
        {
          id: 'obs-1',
          observer_org_id: 'org-1',
          source_org_id: 'org-2',
          execution_event_id: '20240101-120000-ABCD',
          channel_type: 'web',
          last_seen_at: '2024-01-01T00:00:00Z',
        },
      ],
      error: null,
    })

    await recordReferenceObservation(supabase, {
      observerOrgId: 'org-1',
      sourceOrgId: 'org-2',
      executionEventId: '20240101-120000-ABCD',
      channelType: 'web',
    })

    expect(supabase.from('reference_observations').update).toHaveBeenCalled()
  })

  it('gets observation count', async () => {
    supabase.from('reference_observations').select.mockResolvedValue({
      data: [],
      error: null,
      count: 5,
    })

    const count = await getObservationCount(supabase, 'org-1', 30)
    expect(count).toBe(5)
  })
})
