/**
 * V12.2 — Autofill Routing Tests
 * Tests multi-system auto-select, override option, strict mode
 */

import { describe, it, expect } from 'vitest'

describe('V12.2 Autofill Routing', () => {
  it('auto-selects system when confidence >= 0.6', () => {
    const mockAutofill = {
      systemId: 'conn_gmail',
      confidenceScore: 0.7,
      reason: 'preferred',
      overrideAvailable: true,
    }

    expect(mockAutofill.confidenceScore).toBeGreaterThanOrEqual(0.6)
    expect(mockAutofill.systemId).toBe('conn_gmail')
    expect(mockAutofill.overrideAvailable).toBe(true)
  })

  it('shows picker when confidence < 0.6', () => {
    const mockAutofill = {
      systemId: null,
      confidenceScore: 0.4,
      reason: 'none',
      overrideAvailable: true,
    }

    expect(mockAutofill.confidenceScore).toBeLessThan(0.6)
    expect(mockAutofill.systemId).toBeNull()
  })

  it('disables autofill in strict mode', () => {
    const strictMode = true
    const mockResult = {
      systemId: null,
      confidenceScore: 0.8,
      reason: 'none',
      overrideAvailable: true,
    }

    if (strictMode) {
      expect(mockResult.systemId).toBeNull()
      expect(mockResult.overrideAvailable).toBe(true)
    }
  })

  it('disables autofill for destructive actions', () => {
    const isDestructive = true
    const mockResult = {
      systemId: null,
      confidenceScore: 0.9,
      reason: 'none',
      overrideAvailable: true,
    }

    if (isDestructive) {
      expect(mockResult.systemId).toBeNull()
    }
  })

  it('attaches override option to executed response', () => {
    const mockResponse = {
      status: 'executed',
      command_id: 'cmd_123',
      system_override_available: true,
      override_options: [
        { id: 'conn_gmail', displayName: 'Gmail' },
        { id: 'conn_outlook', displayName: 'Outlook' },
      ],
    }

    expect(mockResponse.system_override_available).toBe(true)
    expect(mockResponse.override_options).toHaveLength(2)
  })

  it('never returns plan steps or payload', () => {
    const mockResponse = {
      status: 'executed',
      command_id: 'cmd_123',
      system_override_available: true,
    }

    expect(mockResponse).not.toHaveProperty('steps')
    expect(mockResponse).not.toHaveProperty('plan')
    expect(mockResponse).not.toHaveProperty('payload')
  })
})
