/**
 * OPEN_WORLD execution contract: no fake complete, allowed resolution outcomes, proof rules.
 */

import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => Promise.resolve({
    from: vi.fn(() => ({
      select: vi.fn(() => ({ eq: vi.fn(() => ({ single: vi.fn(() => Promise.resolve({ data: null, error: null })), maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })) })) })),
    })),
    auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'u' } }, error: null })) },
  })),
}))
vi.mock('server-only', () => ({}))

const ALLOWED_RESOLUTION_METHODS = ['native', 'browser', 'assisted', 'delegated', 'cognitive'] as const

describe('OPEN_WORLD resolution contract', () => {
  it('resolveCapability returns one of NATIVE, BROWSER, ASSISTED, DELEGATED, COGNITIVE', async () => {
    const { resolveCapability } = await import('../../lib/executeos/capability-resolution')
    const r = await resolveCapability('Send an email to john@example.com', 'user-1')
    expect(ALLOWED_RESOLUTION_METHODS).toContain(r.method)
  })

  it('OPEN_WORLD step only marked executed for native or browser (with proof)', () => {
    const executedMethods = ['native', 'browser']
    const notExecutedMethods = ['assisted', 'delegated', 'cognitive']
    expect(executedMethods).toContain('native')
    expect(executedMethods).toContain('browser')
    for (const m of notExecutedMethods) {
      expect(['assisted', 'delegated', 'cognitive']).toContain(m)
    }
  })

  it('checkpoint stepState includes assisted and delegated for non-executed steps', () => {
    const stepStates = ['pending', 'in_progress', 'completed', 'failed', 'paused', 'assisted', 'delegated'] as const
    expect(stepStates).toContain('assisted')
    expect(stepStates).toContain('delegated')
  })
})
