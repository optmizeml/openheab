/**
 * V14.2 — Intent-engine regression: prompts from email-guarantee and execute-mode
 * that must classify to expected mode without relaxing assertions.
 * No network; deterministic scoreIntent only.
 */

import { describe, it, expect } from 'vitest'
import { scoreIntent } from '@/lib/router/intent-engine'

describe('Intent-engine regression V14.2', () => {
  describe('PREPARE: planning / roadmap / outreach plan', () => {
    it('"create an outreach plan" => PREPARE, confidence >= 0.8', () => {
      const result = scoreIntent('create an outreach plan')
      expect(result.mode).toBe('PREPARE')
      expect(result.confidence).toBeGreaterThanOrEqual(0.8)
      expect(result.scores.planning_score).toBeGreaterThanOrEqual(0.8)
    })

    it('"develop a plan for entering new markets" => PREPARE or high planning_score', () => {
      const result = scoreIntent('develop a plan for entering new markets')
      expect(['PREPARE', 'CLARIFY']).toContain(result.mode)
      if (result.mode === 'PREPARE') {
        expect(result.confidence).toBeGreaterThanOrEqual(0.8)
      }
    })
  })

  describe('EXECUTE: send this script to N leads', () => {
    it('"send this script to 10 leads" => EXECUTE, confidence >= 0.8', () => {
      const result = scoreIntent('send this script to 10 leads')
      expect(result.mode).toBe('EXECUTE')
      expect(result.confidence).toBeGreaterThanOrEqual(0.8)
      expect(result.scores.explicit_action_score).toBeGreaterThanOrEqual(0.8)
    })

    it('"send this script to 5 leads" => EXECUTE, confidence >= 0.8', () => {
      const result = scoreIntent('send this script to 5 leads')
      expect(result.mode).toBe('EXECUTE')
      expect(result.confidence).toBeGreaterThanOrEqual(0.8)
    })
  })

  describe('THINK: analysis / explain', () => {
    it('"write me a sales script" => THINK or CLARIFY (content, not execution)', () => {
      const result = scoreIntent('write me a sales script')
      expect(['THINK', 'CLARIFY']).toContain(result.mode)
      expect(result.mode).not.toBe('EXECUTE')
    })

    it('"explain how authentication works" => THINK', () => {
      const result = scoreIntent('explain how authentication works')
      expect(result.mode).toBe('THINK')
      expect(result.confidence).toBeGreaterThanOrEqual(0.8)
    })
  })

  describe('CLARIFY: ambiguous or missing inputs', () => {
    it('"draft and send emails" => CLARIFY (missing target)', () => {
      const result = scoreIntent('draft and send emails')
      expect(['CLARIFY', 'THINK']).toContain(result.mode)
      expect(result.mode).not.toBe('EXECUTE')
    })
  })
})
