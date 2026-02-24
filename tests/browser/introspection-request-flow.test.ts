/**
 * Active introspection: when paired but missing, request + poll; when introspection appears, return it.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockIntrospection = {
  url: 'https://example.com/form',
  title: 'Example Form',
  forms: [],
  ctas: [],
}

vi.mock('@/lib/browser/plan/page-introspection', () => ({
  getPageIntrospection: vi.fn(),
}))

describe('Introspection request flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('when paired and introspection available immediately, ensureIntrospection returns it', async () => {
    const { getPageIntrospection } = await import('@/lib/browser/plan/page-introspection')
    vi.mocked(getPageIntrospection).mockResolvedValue({
      introspection: mockIntrospection,
      paired: true,
    })

    const { ensureIntrospection } = await import('@/lib/executeos/browser-introspect-runner')
    const result = await ensureIntrospection({
      userId: 'u1',
      browserTaskId: 'task1',
      url: 'https://example.com/form',
    })

    expect(result.paired).toBe(true)
    expect(result.introspection).toEqual(mockIntrospection)
    expect(result.needsYou).toBeUndefined()
  })

  it('when paired but no introspection, emitEvent called then poll until introspection appears', async () => {
    const { getPageIntrospection } = await import('@/lib/browser/plan/page-introspection')
    let callCount = 0
    vi.mocked(getPageIntrospection).mockImplementation(() => {
      callCount++
      if (callCount === 1) return Promise.resolve({ introspection: null, paired: true })
      if (callCount === 2) return Promise.resolve({ introspection: null, paired: true })
      return Promise.resolve({ introspection: mockIntrospection, paired: true })
    })

    const emitEvent = vi.fn().mockResolvedValue(undefined)
    const { ensureIntrospection } = await import('@/lib/executeos/browser-introspect-runner')
    const resultPromise = ensureIntrospection({
      userId: 'u1',
      url: 'https://example.com',
      emitEvent,
    })

    const result = await resultPromise
    expect(emitEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'user_input_requested',
        data: expect.objectContaining({ reason: 'introspection_pending' }),
      })
    )
    expect(result.paired).toBe(true)
    expect(result.introspection).toEqual(mockIntrospection)
  })

  it('when unpaired, no emit and returns needsYou pair_browser', async () => {
    const { getPageIntrospection } = await import('@/lib/browser/plan/page-introspection')
    vi.mocked(getPageIntrospection).mockResolvedValue({
      introspection: null,
      paired: false,
      needsYou: 'pair_browser',
    })

    const emitEvent = vi.fn()
    const { ensureIntrospection } = await import('@/lib/executeos/browser-introspect-runner')
    const result = await ensureIntrospection({ userId: 'u1', emitEvent })

    expect(emitEvent).not.toHaveBeenCalled()
    expect(result.needsYou).toBe('pair_browser')
    expect(result.paired).toBe(false)
  })
})
