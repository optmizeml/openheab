/**
 * DNEL — Subject bindings tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createChain } from '@/tests/helpers/supabase-mock'
import { createSubjectBinding, getSubjectBindings, getBestBindingForRouting } from '@/lib/bindings/registry'

describe('Subject bindings', () => {
  let supabase: ReturnType<typeof createChain>

  beforeEach(() => {
    supabase = createChain()
  })

  it('creates subject binding with device_id', async () => {
    const bindingId = await createSubjectBinding(supabase, {
      organizationId: 'org-1',
      deviceId: 'dev-1',
      connectionId: null,
      subjectType: 'task',
      subjectFingerprint: 'fp-123',
      providerHint: 'web',
      tabContextHash: 'tab-abc',
    })

    expect(bindingId).toBeTruthy()
    const insert = supabase.from('subject_bindings').insert.mock.calls[0]
    expect(insert[0]).toMatchObject({
      organization_id: 'org-1',
      device_id: 'dev-1',
      connection_id: null,
      subject_type: 'task',
      subject_fingerprint: 'fp-123',
      provider_hint: 'web',
      tab_context_hash: 'tab-abc',
    })
  })

  it('creates subject binding with connection_id', async () => {
    await createSubjectBinding(supabase, {
      organizationId: 'org-1',
      deviceId: null,
      connectionId: 'conn-1',
      subjectType: 'task',
      subjectFingerprint: 'fp-123',
      providerHint: 'slack',
    })

    const insert = supabase.from('subject_bindings').insert.mock.calls[0]
    expect(insert[0]).toMatchObject({
      organization_id: 'org-1',
      device_id: null,
      connection_id: 'conn-1',
      provider_hint: 'slack',
    })
  })

  it('gets subject bindings', async () => {
    supabase.from('subject_bindings').select.mockResolvedValue({
      data: [
        {
          id: 'bind-1',
          organization_id: 'org-1',
          device_id: 'dev-1',
          connection_id: null,
          subject_type: 'task',
          subject_fingerprint: 'fp-123',
          provider_hint: 'web',
          tab_context_hash: 'tab-abc',
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
      error: null,
    })

    const bindings = await getSubjectBindings(supabase, 'org-1', 'task', 'fp-123')
    expect(bindings).toHaveLength(1)
    expect(bindings[0]).toMatchObject({
      organizationId: 'org-1',
      deviceId: 'dev-1',
      subjectType: 'task',
      subjectFingerprint: 'fp-123',
      providerHint: 'web',
    })
  })

  it('gets best binding for routing (prefers connector)', async () => {
    supabase.from('subject_bindings').select.mockResolvedValue({
      data: [
        {
          id: 'bind-1',
          organization_id: 'org-1',
          device_id: 'dev-1',
          connection_id: null,
          subject_type: 'task',
          subject_fingerprint: 'fp-123',
          provider_hint: 'web',
          tab_context_hash: 'tab-abc',
          created_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'bind-2',
          organization_id: 'org-1',
          device_id: null,
          connection_id: 'conn-1',
          subject_type: 'task',
          subject_fingerprint: 'fp-123',
          provider_hint: 'slack',
          tab_context_hash: null,
          created_at: '2026-01-02T00:00:00Z',
        },
      ],
      error: null,
    })

    const binding = await getBestBindingForRouting(supabase, 'org-1', 'task', 'fp-123', 'slack')
    expect(binding).toBeTruthy()
    expect(binding?.connectionId).toBe('conn-1')
    expect(binding?.providerHint).toBe('slack')
  })

  it('returns null if no bindings found', async () => {
    supabase.from('subject_bindings').select.mockResolvedValue({
      data: [],
      error: null,
    })

    const binding = await getBestBindingForRouting(supabase, 'org-1', 'task', 'fp-123')
    expect(binding).toBeNull()
  })
})
