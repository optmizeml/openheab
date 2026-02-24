/**
 * PDL — Reference injection tests
 */

import { describe, it, expect } from 'vitest'
import {
  shouldInjectReference,
  buildReferenceText,
  appendToSlackMessage,
  appendToJiraComment,
  addToStripeMetadata,
} from '@/lib/reference/inject'

describe('Reference injection', () => {
  const event = {
    executionEventId: '20240101-120000-ABCD',
    state: 'completed',
    finality: 'irreversible' as const,
    canonical: true,
    reliance: 'must_rely' as const,
    verifyUrl: 'https://app.executeos.com/verify/event/20240101-120000-ABCD',
    receiptHash: 'abc123def456',
  }

  it('should inject when mode is compact', () => {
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
        event: { ...event, finality: 'soft' },
        mode: 'compact',
        allowPreFinal: false,
        currentFinality: 'soft',
      })
    ).toBe(false)
  })

  it('should inject soft finality with allowPreFinal', () => {
    expect(
      shouldInjectReference({
        event: { ...event, finality: 'soft' },
        mode: 'compact',
        allowPreFinal: true,
        currentFinality: 'soft',
      })
    ).toBe(true)
  })

  it('builds reference text for compact mode', () => {
    const text = buildReferenceText({
      event,
      mode: 'compact',
      allowPreFinal: false,
      currentFinality: 'irreversible',
    })
    expect(text).toContain('[Execution Reference:')
    expect(text).toContain('Verify:')
  })

  it('builds reference text for full mode', () => {
    const text = buildReferenceText({
      event,
      mode: 'full',
      allowPreFinal: false,
      currentFinality: 'irreversible',
    })
    expect(text).toContain('[Execution Reference]')
    expect(text).toContain('Event:')
  })

  it('appends to Slack message', () => {
    const original = 'Hello world'
    const result = appendToSlackMessage(original, {
      event,
      mode: 'compact',
      allowPreFinal: false,
      currentFinality: 'irreversible',
    })
    expect(result).toContain(original)
    expect(result).toContain('[Execution Reference:')
  })

  it('does not append when mode is off', () => {
    const original = 'Hello world'
    const result = appendToSlackMessage(original, {
      event,
      mode: 'off',
      allowPreFinal: false,
      currentFinality: 'irreversible',
    })
    expect(result).toBe(original)
  })

  it('appends to Jira comment', () => {
    const original = 'Task completed'
    const result = appendToJiraComment(original, {
      event,
      mode: 'compact',
      allowPreFinal: false,
      currentFinality: 'irreversible',
    })
    expect(result).toContain(original)
    expect(result).toContain('[Execution Reference:')
  })

  it('adds to Stripe metadata', () => {
    const original = { order_id: '123' }
    const result = addToStripeMetadata(original, {
      event,
      mode: 'compact',
      allowPreFinal: false,
      currentFinality: 'irreversible',
    })
    expect(result.order_id).toBe('123')
    expect(result.executionos_reference).toContain('executionos://ref/')
  })
})
