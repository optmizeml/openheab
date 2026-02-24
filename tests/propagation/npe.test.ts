/**
 * NPE — Network Propagation Engine tests
 * Section 8: requirement engine risk escalation, headers, SDK gateMode, compliance scanner, default-require cron.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  buildRequirementHeadersFromState,
  buildRequirementHeadersMinimal,
  applyRequirementHeaders,
  REQUIREMENT_HEADER_KEYS,
} from '@/lib/propagation/requirement-headers'
import type { WorkflowRequirementState } from '@/lib/propagation/workflow-requirement-engine'
import { ExecutionOSCounterpartyClient } from '../../packages/counterparty/src/executionosCounterpartyClient'

// --- Requirement headers (consistent application) ---
describe('NPE requirement headers', () => {
  it('buildRequirementHeadersFromState sets all keys', () => {
    const state: WorkflowRequirementState = {
      recommended: true,
      required: true,
      gateMode: true,
      risk: 'high',
      reasonCodes: ['RISK_GATE', 'DEFAULT_REQUIRED'],
      computedAt: new Date().toISOString(),
    }
    const h = buildRequirementHeadersFromState(state)
    expect(h[REQUIREMENT_HEADER_KEYS.recommended]).toBe('true')
    expect(h[REQUIREMENT_HEADER_KEYS.required]).toBe('true')
    expect(h[REQUIREMENT_HEADER_KEYS.gateMode]).toBe('true')
    expect(h[REQUIREMENT_HEADER_KEYS.risk]).toBe('high')
    expect(h[REQUIREMENT_HEADER_KEYS.reasonCodes]).toBe('RISK_GATE,DEFAULT_REQUIRED')
  })

  it('buildRequirementHeadersMinimal defaults risk to medium', () => {
    const h = buildRequirementHeadersMinimal({})
    expect(h[REQUIREMENT_HEADER_KEYS.risk]).toBe('medium')
    expect(h[REQUIREMENT_HEADER_KEYS.required]).toBe('false')
    expect(h[REQUIREMENT_HEADER_KEYS.gateMode]).toBe('false')
  })

  it('applyRequirementHeaders merges headers onto response', () => {
    const state: WorkflowRequirementState = {
      recommended: false,
      required: false,
      gateMode: false,
      risk: 'low',
      reasonCodes: [],
      computedAt: new Date().toISOString(),
    }
    const res = new Response('ok', { status: 200, headers: { 'Content-Type': 'text/plain' } })
    const out = applyRequirementHeaders(res, state)
    expect(out.status).toBe(200)
    expect(out.headers.get(REQUIREMENT_HEADER_KEYS.required)).toBe('false')
    expect(out.headers.get(REQUIREMENT_HEADER_KEYS.risk)).toBe('low')
    expect(out.headers.get('Content-Type')).toBe('text/plain')
  })
})

// --- SDK gateMode autoconfig ---
describe('NPE SDK gateMode', () => {
  it('shouldUseGateMode returns true when gateMode is true', () => {
    const client = new ExecutionOSCounterpartyClient({
      baseUrl: 'https://example.com',
      apiKey: 'key',
    })
    expect(client.shouldUseGateMode({ gateMode: true })).toBe(true)
    expect(client.shouldUseGateMode({ gateMode: false })).toBe(false)
    expect(client.shouldUseGateMode({})).toBe(false)
  })
})

// --- Workflow requirement engine (returns valid state shape; risk from behavior) ---
describe('NPE workflow requirement engine', () => {
  it('computeWorkflowRequirementState returns valid state with risk, required, gateMode, reasonCodes', async () => {
    const { computeWorkflowRequirementState } = await import(
      '@/lib/propagation/workflow-requirement-engine'
    )
    const state = await computeWorkflowRequirementState({
      system: 'test-system',
      workflowName: 'test-flow',
    })
    expect(state).toMatchObject({
      recommended: expect.any(Boolean),
      required: expect.any(Boolean),
      gateMode: expect.any(Boolean),
      risk: expect.stringMatching(/^low|medium|high|critical$/),
      reasonCodes: expect.any(Array),
      computedAt: expect.any(String),
    })
    expect(new Date(state.computedAt).getTime()).toBeLessThanOrEqual(Date.now() + 1000)
  })
})

// --- Compliance scanner ---
describe('NPE compliance scanner', () => {
  it('recordComplianceCheck resolves without throw', async () => {
    const { recordComplianceCheck } = await import('@/lib/propagation/compliance-scanner')
    await expect(
      recordComplianceCheck({
        organizationId: '00000000-0000-0000-0000-000000000001',
        system: 'test',
        workflowName: 'test-flow',
        hadValidToken: true,
      })
    ).resolves.toBeUndefined()
  })

  it('recordIntentCompliance no-ops when organizationId is null', async () => {
    const { recordIntentCompliance } = await import('@/lib/propagation/compliance-scanner')
    await expect(
      recordIntentCompliance({
        organizationId: null,
        externalSystem: 'test',
        workflowName: 'test-flow',
        hadTokenInMetadata: false,
      })
    ).resolves.toBeUndefined()
  })
})

// --- Default-require CRON ---
describe('NPE default-require cron', () => {
  it('GET workflow-default-require returns workflows_evaluated and defaults_updated', async () => {
    const { GET } = await import('@/app/api/cron/workflow-default-require/route')
    const res = await GET(new Request('http://localhost/api/cron/workflow-default-require'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({
      workflows_evaluated: expect.any(Number),
      defaults_updated: expect.any(Number),
    })
  })
})
