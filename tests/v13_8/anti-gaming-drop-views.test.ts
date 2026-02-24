/**
 * V13.8 — Botlike UA missing => shouldCountEvent false for viewed.
 */

import { describe, it, expect } from 'vitest'
import { shouldCountEvent } from '@/lib/v13_8/anti-gaming'

describe('V13.8 anti-gaming drop views', () => {
  it('viewed with missing userAgent => do not count', () => {
    const result = shouldCountEvent('192.168.1.1', null, 'viewed', 'PACK1')
    expect(result).toBe(false)
  })

  it('viewed with empty userAgent => do not count', () => {
    const result = shouldCountEvent('192.168.1.1', '', 'viewed', 'PACK1')
    expect(result).toBe(false)
  })

  it('viewed with valid userAgent => count', () => {
    const result = shouldCountEvent('192.168.1.1', 'Mozilla/5.0', 'viewed', 'PACK1')
    expect(result).toBe(true)
  })

  it('copied is not dropped by userAgent', () => {
    const result = shouldCountEvent('192.168.1.1', null, 'copied', 'PACK1')
    expect(result).toBe(true)
  })
})
