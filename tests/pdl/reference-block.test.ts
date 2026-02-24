/**
 * PDL — Reference block tests
 */

import { describe, it, expect } from 'vitest'
import {
  buildReferenceBlock,
  buildCompactReference,
  buildMachineReference,
  parseMachineReference,
  containsReference,
} from '@/lib/reference/block'

describe('Reference block', () => {
  const event = {
    executionEventId: '20240101-120000-ABCD',
    state: 'completed',
    finality: 'irreversible' as const,
    canonical: true,
    reliance: 'must_rely' as const,
    verifyUrl: 'https://app.executeos.com/verify/event/20240101-120000-ABCD',
    receiptHash: 'abc123def456',
  }

  it('builds human-readable reference block', () => {
    const block = buildReferenceBlock(event)
    expect(block).toContain('[Execution Reference]')
    expect(block).toContain('Event: 20240101-120000-ABCD')
    expect(block).toContain('State: completed')
    expect(block).toContain('Finality: irreversible')
    expect(block).toContain('Canonical: true')
    expect(block).toContain('Reliance: must_rely')
    expect(block).toContain('Verify: https://app.executeos.com/verify/event/20240101-120000-ABCD')
    expect(block).toContain('Hash: abc123def456')
  })

  it('builds compact reference', () => {
    const compact = buildCompactReference(event)
    expect(compact).toContain('[Execution Reference:')
    expect(compact).toContain('20240101-120000-ABCD')
    expect(compact).toContain('Verify:')
  })

  it('builds machine reference', () => {
    const machine = buildMachineReference(event)
    expect(machine).toBe('executionos://ref/20240101-120000-ABCD.abc123def456')
  })

  it('builds machine reference without receipt hash', () => {
    const machine = buildMachineReference({ ...event, receiptHash: null })
    expect(machine).toBe('executionos://ref/20240101-120000-ABCD')
  })

  it('parses machine reference', () => {
    const parsed = parseMachineReference('executionos://ref/20240101-120000-ABCD.abc123def456')
    expect(parsed).toEqual({
      executionEventId: '20240101-120000-ABCD',
      receiptHash: 'abc123def456',
    })
  })

  it('parses machine reference without hash', () => {
    const parsed = parseMachineReference('executionos://ref/20240101-120000-ABCD')
    expect(parsed).toEqual({
      executionEventId: '20240101-120000-ABCD',
      receiptHash: null,
    })
  })

  it('returns null for invalid reference', () => {
    expect(parseMachineReference('invalid')).toBeNull()
    expect(parseMachineReference('http://example.com')).toBeNull()
  })

  it('detects references in text', () => {
    expect(containsReference('executionos://ref/123')).toBe(true)
    expect(containsReference('[Execution Reference]')).toBe(true)
    expect(containsReference('[Execution Reference: 123]')).toBe(true)
    expect(containsReference('No reference here')).toBe(false)
  })
})
