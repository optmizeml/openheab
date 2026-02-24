/**
 * OpenHeab — reference-scheme parseReference + formatReference.
 * Supports openheab://ref, executionos://ref, /api/public/clearing/, /public/v/
 */

import { describe, it, expect } from 'vitest'
import { parseReference, formatReference } from '@/lib/brand/reference-scheme'

describe('reference-scheme', () => {
  const id = 'evt_20240207-abc123'

  describe('parseReference', () => {
    it('accepts openheab://ref/<id>', () => {
      expect(parseReference(`openheab://ref/${id}`)).toEqual({ executionEventId: id })
    })

    it('accepts executionos://ref/<id>', () => {
      expect(parseReference(`executionos://ref/${id}`)).toEqual({ executionEventId: id })
    })

    it('accepts /api/public/clearing/<id>', () => {
      expect(parseReference(`/api/public/clearing/${id}`)).toEqual({ executionEventId: id })
    })

    it('accepts /public/v/<id>', () => {
      expect(parseReference(`/public/v/${id}`)).toEqual({ executionEventId: id })
    })

    it('accepts bare id', () => {
      expect(parseReference(id)).toEqual({ executionEventId: id })
    })

    it('returns null for invalid input', () => {
      expect(parseReference('')).toBeNull()
      expect(parseReference('  ')).toBeNull()
      expect(parseReference('http://evil.com/ref/evt')).toBeNull()
      expect(parseReference('openheab://ref/')).toBeNull()
      expect(parseReference('openheab://ref/<>')).toBeNull()
    })
  })

  describe('formatReference', () => {
    it('returns openheab://ref/<id> for display/copy', () => {
      expect(formatReference(id)).toBe(`openheab://ref/${id}`)
    })
  })

  describe('public page constraints', () => {
    it('parsed ref must not contain org_id or plan steps', () => {
      const parsed = parseReference(`openheab://ref/${id}`)
      expect(parsed).not.toBeNull()
      const obj = parsed as { executionEventId: string }
      expect(obj).not.toHaveProperty('org_id')
      expect(obj).not.toHaveProperty('plan')
      expect(obj).not.toHaveProperty('steps')
    })
  })
})
