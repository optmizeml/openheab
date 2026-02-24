/**
 * Tests for runtime install page
 */

import { describe, it, expect } from 'vitest'

describe('Runtime Install Page', () => {
  it('route loads without errors', async () => {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const res = await fetch(`${baseUrl}/public/runtime`)
    
    expect(res.ok).toBe(true)
    const text = await res.text()
    expect(text).toContain('Runtime Node')
  })

  it('pairing guidance present', async () => {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const res = await fetch(`${baseUrl}/public/runtime`)
    const text = await res.text()
    
    expect(text).toContain('Pair')
    expect(text).toContain('pairing')
  })

  it('no org language in public page', async () => {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const res = await fetch(`${baseUrl}/public/runtime`)
    const text = await res.text()
    
    // Should not mention org/workspace
    expect(text).not.toMatch(/organization|workspace|org/i)
  })
})
