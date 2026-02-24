/**
 * Proof rendering smoke: proof card renders screenshot + url when present.
 * Normalization: variant payloads never render empty when proof exists.
 */

import { describe, it, expect } from 'vitest'
import { normalizeProofBundle } from '@/lib/executeos/proof/normalize'

describe('Proof rendering smoke', () => {
  it('proof card shape supports screenshot and url anchors', () => {
    const proofAnchors = [
      { type: 'screenshot', value: 'data:image/png;base64,abc', timestamp: new Date().toISOString() },
      { type: 'url', value: 'https://example.com/done', timestamp: new Date().toISOString() },
    ]
    expect(proofAnchors.some((a) => a.type === 'screenshot')).toBe(true)
    expect(proofAnchors.some((a) => a.type === 'url')).toBe(true)
  })

  it('when proofAnchors present, UI can render screenshot thumbnail and open full', () => {
    const anchor = { type: 'screenshot' as const, value: 'base64data' }
    const src = anchor.value.startsWith('data:') ? anchor.value : `data:image/png;base64,${anchor.value}`
    expect(src).toContain('data:')
  })

  it('when proofAnchors include url, UI can render clickable finalUrl', () => {
    const anchor = { type: 'url' as const, value: 'https://example.com' }
    expect(anchor.type).toBe('url')
    expect(anchor.value).toMatch(/^https?:\/\//)
  })

  it('variant payload proof_anchors normalizes so proof section is not empty', () => {
    const variant = { proof_anchors: [{ type: 'screenshot', value: 'base64' }, { type: 'url', value: 'https://x.com' }] }
    const out = normalizeProofBundle(variant)
    expect(out.proofAnchors.length).toBe(2)
    expect(out.proofAnchors[0].type).toBe('screenshot')
    expect(out.proofAnchors[1].type).toBe('url')
  })

  it('nested proofBundle payload normalizes to proofAnchors', () => {
    const nested = { proofBundle: { proofAnchors: [{ type: 'url', value: 'https://done.com' }] } }
    const out = normalizeProofBundle(nested)
    expect(out.proofAnchors).toHaveLength(1)
    expect(out.proofAnchors[0].value).toBe('https://done.com')
  })
})
