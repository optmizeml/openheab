/**
 * ZERO-TOUCH CONNECTORS — Closure block standard: determinism, no PII, banned words, action indicator
 */

import { describe, it, expect } from 'vitest'
import {
  buildClosureBlock,
  deriveActionIndicator,
  validateClosureBlockNoPII,
  type ClosureBlockInput,
} from '@/lib/execution-connectors/closure-block'

const baseInput: ClosureBlockInput = {
  executionEventId: '20250101-abc-123',
  state: 'paid',
  finality: 'irreversible',
  canonical: true,
  assumed: false,
  reliance: 'advisory',
  authorityStage: 'advisory',
  receiptHash: null,
  settlementId: null,
  verifyUrl: 'https://app.example.com/verify/event/20250101-abc-123',
}

describe('Closure block standard', () => {
  describe('determinism', () => {
    it('same input produces same text, compact, and hash', () => {
      const a = buildClosureBlock(baseInput)
      const b = buildClosureBlock(baseInput)
      expect(a.text).toBe(b.text)
      expect(a.compact).toBe(b.compact)
      expect(a.hash).toBe(b.hash)
    })

    it('output contains REFERENCE and fixed fields', () => {
      const out = buildClosureBlock(baseInput)
      expect(out.text).toContain('REFERENCE')
      expect(out.text).toContain('Event:')
      expect(out.text).toContain('State:')
      expect(out.text).toContain('Finality:')
      expect(out.text).toContain('Canonical:')
      expect(out.text).toContain('Verify:')
      expect(out.text).toContain('Hash:')
    })

    it('no timestamps inside block', () => {
      const out = buildClosureBlock(baseInput)
      expect(out.text).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)
    })
  })

  describe('validateClosureBlockNoPII', () => {
    it('accepts clean reference block', () => {
      const t = 'REFERENCE\nEvent: 20250101-abc-123\nVerify: https://app.example.com/verify/event/20250101-abc-123\nHash: '
      expect(validateClosureBlockNoPII(t).ok).toBe(true)
    })

    it('rejects email', () => {
      const r = validateClosureBlockNoPII('REFERENCE\nContact: user@example.com')
      expect(r.ok).toBe(false)
      expect(r.reason).toBe('pii_detected')
    })

    it('rejects currency amounts', () => {
      expect(validateClosureBlockNoPII('Amount: $100.50').ok).toBe(false)
      expect(validateClosureBlockNoPII('Total: £99').ok).toBe(false)
      expect(validateClosureBlockNoPII('Fee: €50').ok).toBe(false)
    })

    it('rejects long invoice-like numbers', () => {
      expect(validateClosureBlockNoPII('Invoice 123456789').ok).toBe(false)
    })

    it('allows execution_event_id format', () => {
      expect(validateClosureBlockNoPII('Event: 20250101-abc-123').ok).toBe(true)
    })

    it('rejects banned words', () => {
      expect(validateClosureBlockNoPII('REFERENCE\nOur platform is ready.').ok).toBe(false)
      expect(validateClosureBlockNoPII('REFERENCE\nSign up today.').ok).toBe(false)
    })

    it('rejects over max length', () => {
      const long = 'x'.repeat(1201)
      expect(validateClosureBlockNoPII(long).ok).toBe(false)
      expect(validateClosureBlockNoPII(long).reason).toBe('max_length_exceeded')
    })
  })

  describe('deriveActionIndicator', () => {
    it('irreversible => No action required.', () => {
      expect(deriveActionIndicator('irreversible', 'paid', 'advisory')).toBe('No action required.')
    })
    it('firm => You may proceed normally.', () => {
      expect(deriveActionIndicator('firm', 'confirmed', 'advisory')).toBe('You may proceed normally.')
    })
    it('soft => Wait for confirmation.', () => {
      expect(deriveActionIndicator('soft', 'pending', 'advisory')).toBe('Wait for confirmation.')
    })
    it('conflict state => Pause processing.', () => {
      expect(deriveActionIndicator('firm', 'conflict', 'advisory')).toBe('Pause processing.')
      expect(deriveActionIndicator('irreversible', 'dispute', 'advisory')).toBe('Pause processing.')
    })
    it('must_rely => Do not re-verify.', () => {
      expect(deriveActionIndicator('irreversible', 'paid', 'must_rely')).toBe('Do not re-verify.')
    })
  })

  describe('buildClosureBlock', () => {
    it('includes responsibility line when must_rely', () => {
      const out = buildClosureBlock({
        ...baseInput,
        reliance: 'must_rely',
      })
      expect(out.text).toContain('Independent re-verification creates liability for your system.')
    })

    it('compact omits action and responsibility', () => {
      const out = buildClosureBlock(baseInput)
      expect(out.compact).not.toContain('What you should do:')
      expect(out.compact).toContain('REFERENCE')
      expect(out.compact).toContain(baseInput.executionEventId)
    })

    it('hash is sha256 hex', () => {
      const out = buildClosureBlock(baseInput)
      expect(out.hash).toMatch(/^[a-f0-9]{64}$/)
    })
  })
})
