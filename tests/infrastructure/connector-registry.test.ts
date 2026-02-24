/**
 * ExecutionOS v2.3 — Connector registry. Deterministic tests.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { registerConnector, getConnector, getAllConnectors, ensureConnectorsRegistered } from '@/lib/connectors/connector-registry'
import type { ConnectorAdapter, MappedEvent } from '@/lib/connectors/connector-registry'

describe('connector-registry', () => {
  const mockAdapter: ConnectorAdapter = {
    name: 'test',
    profileType: 'billing_profile',
    mapEvent(raw: unknown): MappedEvent | null {
      const o = raw as { id?: string }
      if (!o?.id) return null
      return {
        subjectHash: 'h_' + o.id,
        eventType: 'test_event',
        canonical: true,
        finalizedAt: new Date('2025-01-01T00:00:00Z'),
        executionEventId: 'ev_' + o.id,
        subjectType: 'billing',
        subjectFingerprint: String(o.id),
      }
    },
  }

  beforeEach(() => {
    vi.resetModules()
  })

  it('registerConnector and getConnector return same adapter', () => {
    registerConnector(mockAdapter)
    expect(getConnector('test')).toBe(mockAdapter)
    expect(getConnector('test')?.mapEvent({ id: 'x' })).toEqual({
      subjectHash: 'h_x',
      eventType: 'test_event',
      canonical: true,
      finalizedAt: new Date('2025-01-01T00:00:00Z'),
      executionEventId: 'ev_x',
      subjectType: 'billing',
      subjectFingerprint: 'x',
    })
  })

  it('getConnector returns undefined for unknown name', () => {
    expect(getConnector('unknown')).toBeUndefined()
  })

  it('getAllConnectors includes registered adapter after ensureConnectorsRegistered', async () => {
    registerConnector(mockAdapter)
    await ensureConnectorsRegistered()
    const all = getAllConnectors()
    expect(all.some((a) => a.name === 'test')).toBe(true)
    expect(all.some((a) => a.name === 'stripe')).toBe(true)
    expect(all.some((a) => a.name === 'provisioning')).toBe(true)
  })

  it('mapEvent returns null for unmapped payload', () => {
    registerConnector(mockAdapter)
    expect(getConnector('test')?.mapEvent({})).toBeNull()
    expect(getConnector('test')?.mapEvent(null)).toBeNull()
  })
})
