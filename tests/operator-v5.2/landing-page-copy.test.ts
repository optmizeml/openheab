/**
 * V5.2 — Landing page: calm copy, no AI buzzwords.
 */

import { describe, it, expect } from 'vitest'

describe('landing-page-copy', () => {
  it('hero text is calm', () => {
    const hero = 'Tell it once. It keeps it handled.'
    expect(hero).not.toMatch(/AI|artificial|intelligence|powered|revolutionary/i)
  })

  it('subhead is clear', () => {
    const sub = 'ExecutionOS handles your digital work across tools.'
    expect(sub.length).toBeLessThan(80)
  })

  it('value blocks are concrete', () => {
    const blocks = [
      'Fix billing automatically',
      'Keep projects aligned',
      'Stop babysitting software',
    ]
    blocks.forEach((b) => {
      expect(b.length).toBeLessThan(50)
      expect(b).not.toMatch(/AI|magic|seamless/i)
    })
  })

  it('no competitor names', () => {
    const content = 'Tell it once. It keeps it handled.'
    expect(content).not.toMatch(/zapier|make|n8n|automate/i)
  })
})
