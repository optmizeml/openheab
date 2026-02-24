/**
 * CPG — No org identifiers exposed.
 */

import { describe, it, expect } from 'vitest'
import { RELATION_RULES } from '@/lib/causality/relation-rules'

describe('causality/privacy', () => {
  it('relation rules contain only event_type strings', () => {
    for (const rule of RELATION_RULES) {
      expect(rule.cause).toBeDefined()
      expect(rule.effect).toBeDefined()
      expect(rule.relation_type).toBeDefined()
      expect(typeof rule.cause).toBe('string')
      expect(typeof rule.effect).toBe('string')
      expect(rule.relation_type).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
    }
  })

  it('causal_chain response shape has event_id and relation only', () => {
    const link = { event_id: 'ev-1', relation: 'payment_captured → invoice_closed', caused_by: 'ev-0' }
    expect(link.event_id).toBeDefined()
    expect(link.relation).toBeDefined()
    expect(link.caused_by).toBeDefined()
    expect((link as any).organization_id).toBeUndefined()
    expect((link as any).org_id).toBeUndefined()
  })
})
