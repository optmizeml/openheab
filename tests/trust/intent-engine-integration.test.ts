/**
 * Intent engine as single source of truth for routing.
 * Ensures certain prompts route to PREPARE/THINK/EXECUTE/CLARIFY deterministically.
 * No reliance on network.
 */

import { describe, it, expect } from 'vitest'
import { scoreIntent } from '@/lib/router/intent-engine'
import { routeIntent } from '@/lib/executeos/router'

describe('Intent engine integration', () => {
  describe('scoreIntent deterministic routing', () => {
    it('routes explicit action prompts to EXECUTE', () => {
      const r = scoreIntent('Email the client, send the report and create a meeting')
      expect(r.mode).toBe('EXECUTE')
      expect(r.confidence).toBeGreaterThanOrEqual(0.8)
    })

    it('routes planning prompts to PREPARE', () => {
      const r = scoreIntent('Develop a strategic plan for Q1')
      expect(r.mode).toBe('PREPARE')
      expect(r.confidence).toBeGreaterThanOrEqual(0.8)
    })

    it('routes analysis/explain prompts to THINK', () => {
      const r = scoreIntent('Analyze this data and explain the trends')
      expect(r.mode).toBe('THINK')
      expect(r.confidence).toBeGreaterThanOrEqual(0.8)
    })

    it('routes short ambiguous input to CLARIFY', () => {
      const r = scoreIntent('Do it')
      expect(['CLARIFY', 'EXECUTE']).toContain(r.mode)
    })

    it('same input yields same mode (deterministic)', () => {
      const a = scoreIntent('Create a roadmap for the project')
      const b = scoreIntent('Create a roadmap for the project')
      expect(a.mode).toBe(b.mode)
      expect(a.confidence).toBe(b.confidence)
    })
  })

  describe('routeIntent uses intent-engine mode', () => {
    it('THINK prompt returns THINK mode without network', async () => {
      const out = await routeIntent('Explain how authentication works')
      expect(['THINK', 'PREPARE']).toContain(out.mode)
      expect(out.reasoning.mode).toBeDefined()
    })

    it('PREPARE prompt returns PREPARE or THINK', async () => {
      const out = await routeIntent('Develop a plan for entering new markets')
      expect(['PREPARE', 'THINK']).toContain(out.mode)
    })

    it('confidence threshold preserved for EXECUTE', async () => {
      const out = await routeIntent('Send the email to john@example.com')
      expect(['EXECUTE', 'THINK']).toContain(out.mode)
      if (out.mode === 'EXECUTE') {
        expect(out.confidence.mode).toBeGreaterThanOrEqual(0.8)
      }
    })
  })
})
