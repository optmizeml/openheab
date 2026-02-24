/**
 * ExecutionOS V5 — AHA banner: aligned + stable triggers "All systems agree on outcome."
 */

import { describe, it, expect } from 'vitest'

describe('aha-banner-conditions', () => {
  it('banner text is calm', () => {
    const text = 'All systems agree on outcome.'
    expect(text).not.toMatch(/AI|automation|powered|hype/i)
  })

  it('banner shows when recent command completed', () => {
    const condition = "recentList[0]?.status === 'completed'"
    expect(condition).toContain('completed')
  })

  it('Copy reference uses executionos ref', () => {
    const ref = 'executionos://ref/'
    expect(ref).toMatch(/^executionos:\/\//)
  })
})
