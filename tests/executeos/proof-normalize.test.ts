/**
 * Proof bundle normalization: never empty when proof exists (variant schemas).
 */

import { describe, it, expect } from 'vitest'
import { normalizeProofBundle } from '@/lib/executeos/proof/normalize'

describe('normalizeProofBundle', () => {
  it('returns proofAnchors from { proofAnchors }', () => {
    const out = normalizeProofBundle({
      proofAnchors: [
        { type: 'screenshot', value: 'base64...' },
        { type: 'url', value: 'https://example.com' },
      ],
    })
    expect(out.proofAnchors).toHaveLength(2)
    expect(out.proofAnchors[0].type).toBe('screenshot')
    expect(out.proofAnchors[1].type).toBe('url')
  })

  it('returns proofAnchors from { proof_anchors } (snake_case)', () => {
    const out = normalizeProofBundle({
      proof_anchors: [
        { type: 'url', value: 'https://done.com' },
      ],
    })
    expect(out.proofAnchors).toHaveLength(1)
    expect(out.proofAnchors[0].value).toBe('https://done.com')
  })

  it('parses stringified JSON', () => {
    const out = normalizeProofBundle(JSON.stringify({
      proofAnchors: [{ type: 'screenshot', value: 'data' }],
    }))
    expect(out.proofAnchors).toHaveLength(1)
    expect(out.proofAnchors[0].type).toBe('screenshot')
  })

  it('returns empty for invalid JSON string', () => {
    const out = normalizeProofBundle('not json')
    expect(out.proofAnchors).toHaveLength(0)
  })

  it('unwraps nested { proofBundle: { proofAnchors } }', () => {
    const out = normalizeProofBundle({
      proofBundle: {
        proofAnchors: [{ type: 'screenshot', value: 'x' }],
      },
    })
    expect(out.proofAnchors).toHaveLength(1)
    expect(out.proofAnchors[0].type).toBe('screenshot')
  })

  it('returns empty for null/undefined', () => {
    expect(normalizeProofBundle(null).proofAnchors).toHaveLength(0)
    expect(normalizeProofBundle(undefined).proofAnchors).toHaveLength(0)
  })

  it('prefers proofAnchors over proof_anchors when both present', () => {
    const out = normalizeProofBundle({
      proofAnchors: [{ type: 'a', value: '1' }],
      proof_anchors: [{ type: 'b', value: '2' }],
    })
    expect(out.proofAnchors).toHaveLength(1)
    expect(out.proofAnchors[0].type).toBe('a')
  })
})
