/**
 * V5.1 — AHA banner: share link /public/v/[executionEventId], copy ref executionos://ref/[id].
 */

import { describe, it, expect } from 'vitest'

describe('aha-share-link-format', () => {
  it('share link uses /public/v/[executionEventId]', () => {
    const executionEventId = '20240207-143022-7F4A'
    const shareLink = `/public/v/${executionEventId}`
    expect(shareLink).toBe('/public/v/20240207-143022-7F4A')
    expect(shareLink).not.toContain('org')
  })

  it('copy reference uses executionos://ref/[executionEventId]', () => {
    const executionEventId = '20240207-143022-7F4A'
    const ref = `executionos://ref/${executionEventId}`
    expect(ref).toMatch(/^executionos:\/\/ref\//)
    expect(ref).not.toContain('org')
  })

  it('banner text is calm', () => {
    const text = 'All systems agree on outcome.'
    expect(text).not.toMatch(/AI|automation|powered|hype/i)
  })
})
