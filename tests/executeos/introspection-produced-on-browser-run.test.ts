/**
 * When browser session is paired, introspection is produced/used automatically.
 * When unpaired, NEEDS_YOU(pair_browser) is emitted.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockIntrospection = {
  url: 'https://example.com/form',
  title: 'Example Form',
  forms: [{ fields: [], submitButton: { text: 'Submit', selector: 'button' } }],
  ctas: [],
}

vi.mock('@/lib/browser/plan/page-introspection', () => ({
  getPageIntrospection: vi.fn(),
}))

describe('Introspection produced on browser run', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('when paired with introspection, ensureIntrospection returns introspection', async () => {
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

  it('when unpaired, ensureIntrospection returns needsYou pair_browser', async () => {
    const { getPageIntrospection } = await import('@/lib/browser/plan/page-introspection')
    vi.mocked(getPageIntrospection).mockResolvedValue({
      introspection: null,
      paired: false,
      needsYou: 'pair_browser',
    })

    const { ensureIntrospection } = await import('@/lib/executeos/browser-introspect-runner')
    const result = await ensureIntrospection({
      userId: 'u1',
      browserTaskId: 'task1',
    })

    expect(result.paired).toBe(false)
    expect(result.introspection).toBeNull()
    expect(result.needsYou).toBe('pair_browser')
    expect(result.reason).toBeDefined()
  })

  it('when paired but no introspection yet, returns needsYou human_takeover', async () => {
    const { getPageIntrospection } = await import('@/lib/browser/plan/page-introspection')
    vi.mocked(getPageIntrospection).mockResolvedValue({
      introspection: null,
      paired: true,
    })

    const { ensureIntrospection } = await import('@/lib/executeos/browser-introspect-runner')
    const result = await ensureIntrospection({
      userId: 'u1',
      url: 'https://example.com',
    })

    expect(result.paired).toBe(true)
    expect(result.introspection).toBeNull()
    expect(result.needsYou).toBe('human_takeover')
    expect(result.reason).toContain('Open the page')
  })
})
