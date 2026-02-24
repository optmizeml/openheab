/**
 * Durable introspection requests: DB-backed; create, fulfill, expire.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/browser/plan/page-introspection', () => ({
  getPageIntrospection: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: vi.fn(() => ({
        insert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn(() =>
              Promise.resolve({ data: { id: 'req-123' }, error: null })
            ),
          })),
        })),
        update: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
      })),
    })
  ),
}))

describe('Introspection request durable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('createIntrospectionRequest returns requestId', async () => {
    const { createIntrospectionRequest } = await import('@/lib/executeos/introspection-request-db')
    const id = await createIntrospectionRequest({
      userId: 'user-1',
      url: 'https://example.com',
      taskId: 'task-1',
    })
    expect(id).toBe('req-123')
  })

  it('ensureIntrospection creates DB request when paired but no introspection', async () => {
    const { getPageIntrospection } = await import('@/lib/browser/plan/page-introspection')
    let callCount = 0
    ;(getPageIntrospection as ReturnType<typeof vi.fn>).mockImplementation(() => {
      callCount++
      if (callCount === 1) return Promise.resolve({ introspection: null, paired: true })
      if (callCount === 2) return Promise.resolve({ introspection: null, paired: true })
      return Promise.resolve({
        introspection: { url: 'https://example.com', title: 'Test' },
        paired: true,
      })
    })
    const emitEvent = vi.fn().mockResolvedValue(undefined)
    const { ensureIntrospection } = await import('@/lib/executeos/browser-introspect-runner')
    const result = await ensureIntrospection({
      userId: 'u1',
      url: 'https://example.com',
      runId: 'run-1',
      browserTaskId: 'task-1',
      emitEvent,
    })
    expect(result.introspection).toBeDefined()
    expect(emitEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ reason: 'introspection_pending' }),
      })
    )
  })
})
