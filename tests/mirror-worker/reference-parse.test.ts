/**
 * Tests for mirror worker reference parsing
 */

import { describe, it, expect } from 'vitest'
import { parseMachineReference, extractReferenceBlocks } from '../../../packages/mirror-worker/src/reference-parser.js'

describe('Mirror Worker Reference Parser', () => {
  it('parses executionos://ref URL format', () => {
    const ref = parseMachineReference('executionos://ref/123e4567-e89b-12d3-a456-426614174000')
    expect(ref).toEqual({
      executionEventId: '123e4567-e89b-12d3-a456-426614174000',
      receiptHash: null,
    })
  })

  it('parses executionos://ref URL with receipt hash', () => {
    const ref = parseMachineReference('executionos://ref/123e4567-e89b-12d3-a456-426614174000/abc123def456')
    expect(ref).toEqual({
      executionEventId: '123e4567-e89b-12d3-a456-426614174000',
      receiptHash: 'abc123def456',
    })
  })

  it('parses [Execution Reference] block format', () => {
    const ref = parseMachineReference('[Execution Reference] 123e4567-e89b-12d3-a456-426614174000')
    expect(ref).toEqual({
      executionEventId: '123e4567-e89b-12d3-a456-426614174000',
      receiptHash: null,
    })
  })

  it('parses [Execution Reference] block with receipt hash', () => {
    const ref = parseMachineReference('[Execution Reference] 123e4567-e89b-12d3-a456-426614174000 abc123def456')
    expect(ref).toEqual({
      executionEventId: '123e4567-e89b-12d3-a456-426614174000',
      receiptHash: 'abc123def456',
    })
  })

  it('returns null for invalid reference', () => {
    const ref = parseMachineReference('not a reference')
    expect(ref).toBeNull()
  })

  it('extracts multiple references from text', () => {
    const text = `
      Check this: executionos://ref/123e4567-e89b-12d3-a456-426614174000
      Also: [Execution Reference] 456e7890-e89b-12d3-a456-426614174001
    `
    const refs = extractReferenceBlocks(text)
    expect(refs.length).toBe(2)
    expect(refs).toContain('executionos://ref/123e4567-e89b-12d3-a456-426614174000')
    expect(refs).toContain('[Execution Reference] 456e7890-e89b-12d3-a456-426614174001')
  })

  it('deduplicates references', () => {
    const text = `
      executionos://ref/123e4567-e89b-12d3-a456-426614174000
      executionos://ref/123e4567-e89b-12d3-a456-426614174000
    `
    const refs = extractReferenceBlocks(text)
    expect(refs.length).toBe(1)
  })
})
