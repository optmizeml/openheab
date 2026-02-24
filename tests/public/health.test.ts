/**
 * Tests for public health endpoint
 */

import { describe, it, expect } from 'vitest'

describe('Public Health Endpoint', () => {
  it('returns ok + version', async () => {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const res = await fetch(`${baseUrl}/api/health`)
    
    expect(res.ok).toBe(true)
    const data = await res.json()
    
    expect(data).toHaveProperty('ok')
    expect(data.ok).toBe(true)
    expect(data).toHaveProperty('version')
    expect(data).toHaveProperty('timestamp')
    
    // Ensure no secrets
    const jsonStr = JSON.stringify(data)
    expect(jsonStr).not.toMatch(/secret|token|password|key/i)
  })

  it('health output shape is correct', async () => {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const res = await fetch(`${baseUrl}/api/health`)
    
    if (res.ok) {
      const data = await res.json()
      expect(typeof data.ok).toBe('boolean')
      expect(typeof data.version).toBe('string')
      expect(typeof data.timestamp).toBe('string')
    }
  })
})
