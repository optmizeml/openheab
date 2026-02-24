/**
 * Phase 45 — Public install destination. Smoke: install page exists and exports default.
 */

import { describe, it, expect } from 'vitest'

describe('public install flow', () => {
  it('install page module exists and has default export', async () => {
    const mod = await import('@/app/public/install/page')
    expect(mod).toBeDefined()
    expect(mod.default).toBeDefined()
    expect(typeof mod.default).toBe('function')
  })
})
