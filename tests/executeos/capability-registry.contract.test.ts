/**
 * Capability registry contract: every registered capability has id, description, riskLevel.
 * Planner capability list is built from registry (see planner-capabilities).
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { capabilityRegistry } from '@/lib/executeos/capability-registry'

describe('Capability registry contract', () => {
  it('every registered capability has id, description, riskLevel', () => {
    const list = capabilityRegistry.list()
    for (const id of list) {
      const def = capabilityRegistry.get(id)
      expect(def).toBeDefined()
      expect(def!.id).toBe(id)
      expect(typeof def!.description).toBe('string')
      expect(def!.description.length).toBeGreaterThan(0)
      expect(['low', 'medium', 'high']).toContain(def!.riskLevel)
    }
  })

  it('get(unknown) returns undefined', () => {
    expect(capabilityRegistry.get('unknown.capability.xyz')).toBeUndefined()
  })
})
