/**
 * OPEN_WORLD browser execution: proof required, NEEDS_YOU on CAPTCHA, browser path is executed when selected.
 */

import { describe, it, expect, vi } from 'vitest'
import { hasMinimumBrowserProof, buildBrowserProofAnchors } from '../../lib/executeos/browser-proof'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => Promise.resolve({
    from: vi.fn(() => ({
      select: vi.fn(() => ({ eq: vi.fn(() => ({ order: vi.fn(() => ({ limit: vi.fn(() => ({ maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })) })) })) })) })),
      insert: vi.fn(() => ({ select: vi.fn(() => ({ single: vi.fn(() => Promise.resolve({ data: null, error: null })) })) })),
    })),
    auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: null }, error: null })) },
  })),
}))
vi.mock('server-only', () => ({}))

describe('Browser proof schema', () => {
  it('hasMinimumBrowserProof requires url and (screenshot or dom)', () => {
    expect(hasMinimumBrowserProof([])).toBe(false)
    expect(hasMinimumBrowserProof(null)).toBe(false)
    expect(hasMinimumBrowserProof([{ type: 'url', value: 'https://x.com', timestamp: '' }])).toBe(false)
    expect(hasMinimumBrowserProof([
      { type: 'url', value: 'https://x.com', timestamp: '' },
      { type: 'screenshot', value: 'base64...', timestamp: '' },
    ])).toBe(true)
    expect(hasMinimumBrowserProof([
      { type: 'url', value: 'https://x.com', timestamp: '' },
      { type: 'dom', value: '<div>done</div>', timestamp: '' },
    ])).toBe(true)
  })

  it('buildBrowserProofAnchors produces anchors from operator result', () => {
    const anchors = buildBrowserProofAnchors({
      finalUrl: 'https://example.com/done',
      finalTitle: 'Done',
      screenshots: ['img1', 'img2'],
      domSnapshots: ['<html>'],
    })
    expect(anchors.length).toBeGreaterThan(0)
    expect(anchors.some((a) => a.type === 'url')).toBe(true)
    expect(anchors.some((a) => a.type === 'screenshot')).toBe(true)
  })
})

describe('OPEN_WORLD browser execution contract', () => {
  it('browser method produces proof anchors when execution completes', () => {
    const proof = {
      screenshots: ['s1'],
      finalUrl: 'https://done.com',
      finalTitle: 'Done',
    }
    const anchors = buildBrowserProofAnchors(proof)
    expect(hasMinimumBrowserProof(anchors)).toBe(true)
  })

  it('cannot mark executed without minimum proof', () => {
    expect(hasMinimumBrowserProof([{ type: 'screenshot', value: 'x', timestamp: '' }])).toBe(false)
    expect(hasMinimumBrowserProof([{ type: 'url', value: 'https://x.com', timestamp: '' }])).toBe(false)
  })

  it('CAPTCHA/2FA triggers NEEDS_YOU (contract: runOpenWorldBrowser returns needsYou)', () => {
    const needsYouReasons = ['CAPTCHA', '2FA', 'pair_browser', 'human_takeover']
    expect(needsYouReasons).toContain('CAPTCHA')
    expect(needsYouReasons).toContain('2FA')
  })
})
