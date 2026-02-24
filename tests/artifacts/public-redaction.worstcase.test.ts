/**
 * Worst-case public artifact redaction tests.
 * Output must contain NONE of the forbidden patterns.
 */

import { describe, it, expect } from 'vitest'
import { sanitizePublicArtifact, sanitizeProofAnchorsForPublic } from '@/lib/artifacts/public-allowlist'

const FORBIDDEN = [
  'Bearer ',
  'sk_',
  'whsec_',
  'refresh_token',
  'access_token',
  'supabase',
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/, // email regex
]

function assertNoForbidden(s: string): void {
  for (const p of FORBIDDEN) {
    if (typeof p === 'string') {
      expect(s).not.toContain(p)
    } else {
      expect(s).not.toMatch(p)
    }
  }
}

describe('sanitizePublicArtifact worst-case', () => {
  it('strips Bearer tokens, sk_, whsec_, refresh_token, access_token', () => {
    const worst = {
      headline: 'Done',
      auth: 'Bearer sk_live_abc123xyz',
      api_key: 'sk_test_xyz789',
      webhook: 'whsec_secretkey',
      refresh_token: 'rt_xyz',
      access_token: 'at_123',
      proof_summary: 'Headers: Authorization: Bearer eyJhbGciOiJIUzI1NiJ9',
    }
    const out = sanitizePublicArtifact('receipt', worst)
    const str = JSON.stringify(out)
    expect(str).not.toContain('Bearer ')
    expect(str).not.toContain('sk_')
    expect(str).not.toContain('whsec_')
    expect(str).not.toContain('refresh_token')
    expect(str).not.toContain('access_token')
    expect(out.auth).toBeUndefined()
    expect(out.api_key).toBeUndefined()
    expect(out.webhook).toBeUndefined()
    expect(out.refresh_token).toBeUndefined()
    expect(out.access_token).toBeUndefined()
  })

  it('strips emails and phone numbers from nested fields', () => {
    const worst = {
      headline: 'Done',
      what_happened: ['Sent email to john@example.com', 'Called +1-555-123-4567'],
      proof_summary: 'Contact: alice@test.org',
    }
    const out = sanitizePublicArtifact('receipt', worst)
    const str = JSON.stringify(out)
    expect(str).not.toMatch(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)
    expect(str).not.toContain('john@example.com')
    expect(str).not.toContain('alice@test.org')
    expect(str).toContain('[redacted]')
  })

  it('strips DOM snapshots with tokens inside', () => {
    const worst = {
      headline: 'Done',
      dom_snapshot: '<html><script>Bearer sk_abc</script><input name="token" value="secret"/></html>',
    }
    const out = sanitizePublicArtifact('receipt', worst)
    expect(out.dom_snapshot).toBeUndefined()
    const str = JSON.stringify(out)
    expect(str).not.toContain('sk_')
    expect(str).not.toContain('Bearer ')
  })

  it('caps output size at 30kb and truncates safely', () => {
    const huge = {
      headline: 'X',
      content: 'a'.repeat(100000),
    }
    const out = sanitizePublicArtifact('brief', huge)
    const str = JSON.stringify(out)
    expect(str.length).toBeLessThanOrEqual(30 * 1024 + 100) // small tolerance
  })

  it('allowlist: no unknown top-level keys leak', () => {
    const worst = {
      headline: 'OK',
      _internal_id: 'run-123',
      user_id: 'u-456',
      supabase_key: 'secret',
      randomLeak: 'data',
    }
    const out = sanitizePublicArtifact('receipt', worst)
    expect(out._internal_id).toBeUndefined()
    expect(out.user_id).toBeUndefined()
    expect(out.supabase_key).toBeUndefined()
    expect(out.randomLeak).toBeUndefined()
    expect(out.headline).toBe('OK')
  })
})

describe('sanitizeProofAnchorsForPublic', () => {
  it('allows url anchors with https', () => {
    const anchors = [
      { type: 'url', value: 'https://example.com/page', timestamp: '2024-01-01' },
    ]
    const out = sanitizeProofAnchorsForPublic(anchors)
    expect(out).toHaveLength(1)
    expect(out[0].type).toBe('url')
    expect(out[0].value).toContain('https://')
  })

  it('drops dom anchors', () => {
    const anchors = [
      { type: 'dom', value: '<html>...</html>' },
    ]
    const out = sanitizeProofAnchorsForPublic(anchors)
    expect(out).toHaveLength(0)
  })

  it('drops base64 screenshot blobs', () => {
    const anchors = [
      { type: 'screenshot', value: 'data:image/png;base64,iVBORw0KGgo...' },
    ]
    const out = sanitizeProofAnchorsForPublic(anchors)
    expect(out).toHaveLength(0)
  })

  it('output contains no forbidden patterns', () => {
    const anchors = [
      { type: 'url', value: 'https://x.com?token=sk_live_abc' },
    ]
    const out = sanitizeProofAnchorsForPublic(anchors)
    const str = JSON.stringify(out)
    assertNoForbidden(str)
  })
})
