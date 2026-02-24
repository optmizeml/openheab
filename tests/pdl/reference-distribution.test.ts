/**
 * Protocol Distribution Layer — Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  buildReferenceBlock,
  buildCompactReference,
  buildMachineReference,
  parseMachineReference,
  containsReference,
} from '@/lib/reference/block'
import {
  shouldInjectReference,
  appendToSlackMessage,
  appendToJiraComment,
} from '@/lib/reference/inject'
import type { ExecutionEventReference } from '@/lib/reference/block'

describe('Reference Block', () => {
  const event: ExecutionEventReference = {
    executionEventId: '20260101-120000-ABCD',
    state: 'completed',
    finality: 'irreversible',
    canonical: true,
    reliance: 'must_rely',
    verifyUrl: 'https://app.executeos.com/verify/event/20260101-120000-ABCD',
    receiptHash: 'abc123def456',
  }

  it('builds human-readable reference block', () => {
    const block = buildReferenceBlock(event)
    expect(block).toContain('[Execution Reference]')
    expect(block).toContain('Event: 20260101-120000-ABCD')
    expect(block).toContain('State: completed')
    expect(block).toContain('Finality: irreversible')
    expect(block).toContain('Canonical: true')
    expect(block).toContain('Reliance: must_rely')
    expect(block).toContain('Hash: abc123def456')
  })

  it('builds compact reference', () => {
    const compact = buildCompactReference(event)
    expect(compact).toContain('[Execution Reference:')
    expect(compact).toContain('20260101-120000-ABCD')
    expect(compact).toContain('Verify:')
  })

  it('builds machine reference', () => {
    const machine = buildMachineReference(event)
    expect(machine).toBe('executionos://ref/20260101-120000-ABCD.abc123def456')
  })

  it('parses machine reference', () => {
    const parsed = parseMachineReference('executionos://ref/20260101-120000-ABCD.abc123def456')
    expect(parsed).toEqual({
      executionEventId: '20260101-120000-ABCD',
      receiptHash: 'abc123def456',
    })
  })

  it('detects references in text', () => {
    expect(containsReference('executionos://ref/123')).toBe(true)
    expect(containsReference('[Execution Reference]')).toBe(true)
    expect(containsReference('[Execution Reference: 123]')).toBe(true)
    expect(containsReference('no reference here')).toBe(false)
  })
})

describe('Reference Injection', () => {
  const event: ExecutionEventReference = {
    executionEventId: '20260101-120000-ABCD',
    state: 'completed',
    finality: 'irreversible',
    canonical: true,
    reliance: 'must_rely',
    verifyUrl: 'https://app.executeos.com/verify/event/20260101-120000-ABCD',
  }

  it('should inject when mode is not off', () => {
    expect(
      shouldInjectReference({
        event,
        mode: 'compact',
        allowPreFinal: false,
        currentFinality: 'irreversible',
      })
    ).toBe(true)
  })

  it('should not inject when mode is off', () => {
    expect(
      shouldInjectReference({
        event,
        mode: 'off',
        allowPreFinal: false,
        currentFinality: 'irreversible',
      })
    ).toBe(false)
  })

  it('should not inject soft finality without allowPreFinal', () => {
    expect(
      shouldInjectReference({
        event,
        mode: 'compact',
        allowPreFinal: false,
        currentFinality: 'soft',
      })
    ).toBe(false)
  })

  it('should inject soft finality with allowPreFinal', () => {
    expect(
      shouldInjectReference({
        event,
        mode: 'compact',
        allowPreFinal: true,
        currentFinality: 'soft',
      })
    ).toBe(true)
  })

  it('appends to Slack message (append-only)', () => {
    const original = 'Hello world'
    const result = appendToSlackMessage(
      original,
      {
        event,
        mode: 'compact',
        allowPreFinal: false,
        currentFinality: 'irreversible',
      }
    )
    expect(result).toContain(original)
    expect(result.length).toBeGreaterThan(original.length)
    expect(result).toContain('[Execution Reference:')
  })

  it('appends to Jira comment (append-only)', () => {
    const original = 'Task completed'
    const result = appendToJiraComment(
      original,
      {
        event,
        mode: 'full',
        allowPreFinal: false,
        currentFinality: 'irreversible',
      }
    )
    expect(result).toContain(original)
    expect(result.length).toBeGreaterThan(original.length)
    expect(result).toContain('[Execution Reference]')
  })

  it('does not modify original text when mode is off', () => {
    const original = 'Hello world'
    const result = appendToSlackMessage(
      original,
      {
        event,
        mode: 'off',
        allowPreFinal: false,
        currentFinality: 'irreversible',
      }
    )
    expect(result).toBe(original)
  })
})
