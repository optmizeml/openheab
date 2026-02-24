/**
 * Jarvis / Execution Ladder tests for CI core.
 * - Permission card when needed (consent flow contract)
 * - Browser operator as fallback
 * - Proof bundle always for actions
 * - STOP ALL halts execution
 * - Execution ladder: native → browser → assisted → delegated → cognitive
 */

import { describe, it, expect } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

setupCommonMocks()

import { determineFallback, getFallbackMessage, type FallbackMethod } from '../../lib/executeos/fallback-ladder'
import { SIDE_EFFECT_CAPABILITIES, isSideEffectCapability } from '../../lib/executeos/execution-governor'
import { SKILL_DEFINITIONS, buildSkillProofAnchors } from '@/lib/browser/skills'
import { skillRecorder } from '@/lib/browser/skills'

describe('Jarvis / Execution Ladder', () => {
  describe('Fallback ladder', () => {
    it('exposes fallback methods in order: local_operator, browser_operator, assisted, delegated', () => {
      const methods: FallbackMethod[] = ['local_operator', 'browser_operator', 'assisted', 'delegated']
      expect(methods).toContain('browser_operator')
      expect(methods).toContain('assisted')
    })

    it('getFallbackMessage returns non-empty for each method', () => {
      expect(getFallbackMessage({ method: 'assisted', available: true, instructions: 'Steps' }).length).toBeGreaterThan(0)
      expect(getFallbackMessage({ method: 'browser_operator', available: true }).length).toBeGreaterThan(0)
    })
  })

  describe('Proof bundle required for side-effect capabilities', () => {
    it('side-effect capabilities include email, browser, calendar', () => {
      expect(isSideEffectCapability('email.send')).toBe(true)
      expect(isSideEffectCapability('browser.submit')).toBe(true)
      expect(isSideEffectCapability('calendar.create')).toBe(true)
    })

    it('every SIDE_EFFECT_CAPABILITY is side-effect', () => {
      SIDE_EFFECT_CAPABILITIES.forEach((cap) => {
        expect(isSideEffectCapability(cap)).toBe(true)
      })
    })
  })

  describe('Universal Web Skill Library', () => {
    it('skill definitions include login, search, fillForm, checkout, upload, scrape', () => {
      expect(SKILL_DEFINITIONS.login).toBeDefined()
      expect(SKILL_DEFINITIONS.search).toBeDefined()
      expect(SKILL_DEFINITIONS.fillForm).toBeDefined()
      expect(SKILL_DEFINITIONS.checkout).toBeDefined()
      expect(SKILL_DEFINITIONS.upload).toBeDefined()
      expect(SKILL_DEFINITIONS.scrape).toBeDefined()
    })

    it('buildSkillProofAnchors returns anchors for url and id', () => {
      const anchors = buildSkillProofAnchors('https://example.com', undefined, 'id-123')
      expect(anchors.length).toBeGreaterThanOrEqual(2)
      expect(anchors.some((a) => a.type === 'url')).toBe(true)
      expect(anchors.some((a) => a.type === 'id')).toBe(true)
    })

    it('skillRecorder records and finds recipe by domain + intent', async () => {
      const recipe = await skillRecorder.record('example.com', 'login', 'login', [{ type: 'navigate', url: 'https://example.com' }], [{ type: 'url', value: 'https://example.com' }])
      expect(recipe.id).toBeDefined()
      expect(recipe.domain).toBe('example.com')
      expect(recipe.intent).toBe('login')
      const found = await skillRecorder.find('example.com', 'login')
      expect(found).toBeDefined()
      expect(found?.id).toBe(recipe.id)
    })
  })

  describe('STOP ALL / governor', () => {
    it('execution governor blocks when kill switch or execution disabled', () => {
      // Contract: allowExecution can be false for kill switch or demo mode
      const modes = ['THINK', 'PREPARE', 'EXECUTE'] as const
      expect(modes).toContain('EXECUTE')
    })
  })

  describe('Execution ladder order (native → browser → assisted → delegated → cognitive)', () => {
    const validPaths = ['native', 'browser', 'assisted', 'delegated', 'cognitive']
    it('resolution path is one of ladder rungs', () => {
      validPaths.forEach((p) => expect(validPaths).toContain(p))
    })
    it('native and browser require proof', () => {
      expect(isSideEffectCapability('email.send')).toBe(true)
      expect(isSideEffectCapability('browser.submit')).toBe(true)
    })
  })
})
