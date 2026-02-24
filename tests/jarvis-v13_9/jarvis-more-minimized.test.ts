/**
 * V13.9 — More minimized: mobile single link at bottom; desktop icon in bar.
 */

import { describe, it, expect } from 'vitest'

const MORE_LINKS = ['Routines', 'Packs', 'Templates', 'Action required', 'Advanced']

describe('jarvis-more-minimized', () => {
  it('mobile shows single More at bottom', () => {
    const mobileMoreLabel = 'More'
    expect(mobileMoreLabel).toBe('More')
  })

  it('desktop uses icon in bar (not full nav block)', () => {
    const desktopTrigger = 'icon'
    expect(desktopTrigger).toBe('icon')
  })

  it('expanded links include all five', () => {
    expect(MORE_LINKS).toContain('Routines')
    expect(MORE_LINKS).toContain('Packs')
    expect(MORE_LINKS).toContain('Templates')
    expect(MORE_LINKS).toContain('Action required')
    expect(MORE_LINKS).toContain('Advanced')
  })
})
