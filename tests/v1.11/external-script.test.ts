/**
 * External Script Test
 * 
 * Tests that external verifier script can parse references and verify endpoints.
 */

import { describe, it, expect } from 'vitest'
import { parseReference } from '@/scripts/external/verify-reference'

describe('External Verifier Script', () => {
  it('parses executionos://ref URL', () => {
    const ref = 'executionos://ref/abc123'
    const result = parseReference(ref)
    expect(result).toBe('abc123')
  })

  it('parses plain execution event ID', () => {
    const ref = 'abc123'
    const result = parseReference(ref)
    expect(result).toBe('abc123')
  })

  it('rejects invalid reference format', () => {
    const ref = 'invalid://format'
    const result = parseReference(ref)
    expect(result).toBeNull()
  })

  it('handles reference with special characters', () => {
    const ref = 'executionos://ref/abc-123_xyz'
    const result = parseReference(ref)
    expect(result).toBe('abc-123_xyz')
  })
})
