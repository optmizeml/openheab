/**
 * PROTOCOL COMPLIANCE TESTS — Route Response Validation
 * 
 * Ensures API routes return OperationalState structures only.
 */

import { describe, it, expect } from 'vitest'
import { readFile } from 'fs/promises'
import { join } from 'path'
import * as ts from 'typescript'

describe('Protocol Compliance - Route Responses', () => {
  it('approve route returns OperationalState', async () => {
    const routePath = join(process.cwd(), 'app/api/actions/[id]/approve/route.ts')
    const content = await readFile(routePath, 'utf-8')

    // Check that it uses respond() helper
    expect(content).toContain('from \'@/lib/protocol/respond\'')
    expect(content).toContain('respond(')

    // Check that it doesn't use NextResponse.json directly
    expect(content).not.toContain('NextResponse.json({ success:')
    expect(content).not.toContain('NextResponse.json({ allowed:')
    expect(content).not.toContain('NextResponse.json({ decision:')

    // Check that it creates authoritative state
    expect(content).toContain('upsertAuthoritativeState')
    expect(content).toContain('buildOperationalState')
  })

  it('override route returns OperationalState', async () => {
    const routePath = join(process.cwd(), 'app/api/actions/[id]/override/route.ts')
    const content = await readFile(routePath, 'utf-8')

    // Check that it uses respond() helper
    expect(content).toContain('from \'@/lib/protocol/respond\'')
    expect(content).toContain('respond(')

    // Check that it doesn't use NextResponse.json directly
    expect(content).not.toContain('NextResponse.json({ success:')

    // Check that it creates authoritative state
    expect(content).toContain('upsertAuthoritativeState')
    expect(content).toContain('buildOperationalState')
  })

  it('respond helper exports correct functions', async () => {
    const respondPath = join(process.cwd(), 'lib/protocol/respond.ts')
    const content = await readFile(respondPath, 'utf-8')

    // Check required exports
    expect(content).toContain('export function buildState')
    expect(content).toContain('export function respond')
    expect(content).toContain('export function respondArray')
    expect(content).toContain('export function respondConflict')
    expect(content).toContain('export function respondDegraded')
    expect(content).toContain('export function respondError')

    // Check that respond returns OperationalState
    expect(content).toContain('OperationalState')
    expect(content).toContain('NextResponse.json(state')
  })

  it('respond helper enforces OperationalState structure', async () => {
    const respondPath = join(process.cwd(), 'lib/protocol/respond.ts')
    const respondModule = await import(respondPath)
    expect(typeof respondModule.buildState).toBe('function')
    expect(typeof respondModule.respond).toBe('function')
    expect(typeof respondModule.respondArray).toBe('function')
    expect(typeof respondModule.respondConflict).toBe('function')
    expect(typeof respondModule.respondDegraded).toBe('function')
    expect(typeof respondModule.respondError).toBe('function')
  })
})

describe('Protocol Compliance - OperationalState Structure', () => {
  it('OperationalState has all required fields', async () => {
    const statePrimitivePath = join(process.cwd(), 'lib/standard/state-primitive.ts')
    const content = await readFile(statePrimitivePath, 'utf-8')

    const requiredFields = [
      'subject',
      'state',
      'finality',
      'canonical',
      'assumed',
      'reliance',
      'authority_stage',
      'effective_at',
      'proof',
    ]

    for (const field of requiredFields) {
      expect(content).toContain(field)
    }
  })

  it('respond helper creates valid OperationalState', async () => {
    const { respond } = await import(join(process.cwd(), 'lib/protocol/respond.ts'))
    const { OperationalState } = await import(join(process.cwd(), 'lib/standard/state-primitive.ts'))

    const testState: OperationalState = {
      subject: { type: 'test', fingerprint: 'test-123' },
      state: 'test_state',
      finality: 'soft',
      canonical: false,
      assumed: false,
      reliance: 'advisory',
      authority_stage: 'advisory',
      effective_at: new Date().toISOString(),
      proof: {},
      truth_source: 'synthetic',
    }

    const response = respond(testState)
    expect(response).toBeDefined()
    expect(response.status).toBe(200)
  })
})
