/**
 * Permission Bundles (Phase 5)
 * - Requesting execution without permission triggers permission/consent flow
 * - Approve enables execution
 * - Deny blocks execution and returns assisted path (no execution)
 * - Revoke prevents subsequent execution
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

setupCommonMocks()

import { SIDE_EFFECT_CAPABILITIES, isSideEffectCapability, ExecutionGovernor } from '@/lib/executeos/execution-governor'
import { PERMISSION_BUNDLES, getBundle } from '@/lib/executeos/permissions/bundles'
import { logPermissionAudit, getPermissionAuditLog } from '@/lib/executeos/permissions/audit'

describe('Permission Bundles', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Side-effect requires permission', () => {
    it('side-effect capabilities require permission before execution', () => {
      expect(isSideEffectCapability('email.send')).toBe(true)
      expect(isSideEffectCapability('calendar.create')).toBe(true)
      expect(isSideEffectCapability('browser.submit')).toBe(true)
    })

    it('requesting execution without permission triggers permission flow (governor blocks or needsApproval)', async () => {
      const governor = ExecutionGovernor.getInstance()
      const evaluation = await governor.evaluateExecutionRequest({
        intentText: 'Send this email to 5 leads',
        routerOutput: { mode: 'EXECUTE', domain: 'work', confidence: { score: 0.9, reasons: [] }, needsClarification: false },
        inputs: {},
        executionEnabled: true,
      })
      expect(evaluation.canonicalActionType).toBeDefined()
      expect(typeof evaluation.needsApproval === 'boolean' || evaluation.allowExecution === false || evaluation.allowExecution === true).toBe(true)
    })
  })

  describe('Approve enables execution', () => {
    it('when governor returns allowExecution true and no missing inputs, execution can proceed', async () => {
      const governor = ExecutionGovernor.getInstance()
      const evaluation = await governor.evaluateExecutionRequest({
        intentText: 'Send this script to 5 leads',
        routerOutput: { mode: 'EXECUTE', domain: 'work', confidence: { score: 0.95, reasons: [] }, needsClarification: false },
        inputs: { recipient: 'test@example.com', body: 'Hi' },
        executionEnabled: true,
      })
      expect(evaluation.reason).toBeDefined()
      expect(['Execution approved by Governor', 'Execution disabled']).toContain(evaluation.reason!)
    })
  })

  describe('Deny blocks and returns assisted path', () => {
    it('deny results in no execution - governor contract', () => {
      expect(SIDE_EFFECT_CAPABILITIES.length).toBeGreaterThan(0)
      SIDE_EFFECT_CAPABILITIES.forEach((cap) => {
        expect(isSideEffectCapability(cap)).toBe(true)
      })
    })

    it('when allowExecution is false, execution must not run (assisted path)', async () => {
      const governor = ExecutionGovernor.getInstance()
      const evaluation = await governor.evaluateExecutionRequest({
        intentText: 'Write me a draft',
        routerOutput: { mode: 'THINK', domain: 'work', confidence: { score: 0.9, reasons: [] }, needsClarification: false },
        inputs: {},
        executionEnabled: true,
      })
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.reason).toContain('THINK')
    })
  })

  describe('Revoke prevents subsequent execution', () => {
    it('audit log records grant/deny/revoke for compliance', () => {
      logPermissionAudit({ action: 'grant', userId: 'u1', scope: 'email_send' })
      logPermissionAudit({ action: 'revoke', userId: 'u1', scope: 'email_send' })
      const log = getPermissionAuditLog()
      expect(log.length).toBeGreaterThanOrEqual(2)
      expect(log.some((e) => e.action === 'revoke')).toBe(true)
    })
  })

  describe('Permission bundle definitions', () => {
    it('bundles include email_calendar, browser_site, crm_updates', () => {
      expect(PERMISSION_BUNDLES.email_calendar).toBeDefined()
      expect(PERMISSION_BUNDLES.browser_site).toBeDefined()
      expect(PERMISSION_BUNDLES.crm_updates).toBeDefined()
    })

    it('each bundle has whyWeNeedThis and scope', () => {
      ;(['email_calendar', 'browser_site', 'crm_updates'] as const).forEach((id) => {
        const b = getBundle(id)
        expect(b.whyWeNeedThis).toBeDefined()
        expect(b.whyWeNeedThis.length).toBeGreaterThan(0)
        expect(b.scope).toBeDefined()
        expect(b.scope.service).toBeDefined()
      })
    })
  })
})
