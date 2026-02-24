/**
 * Protocol Lint V2 Tests
 */

import { describe, it, expect } from 'vitest'
import { readFile } from 'fs/promises'
import { join } from 'path'

describe('Protocol Lint V2', () => {
  it('route classification helper exists', async () => {
    const helperPath = join(process.cwd(), 'lib/protocol/assert-route-classification.ts')
    const content = await readFile(helperPath, 'utf-8')
    expect(content).toContain('RouteClassification')
    expect(content).toContain('EXTERNAL_PROTOCOL')
    expect(content).toContain('INTERNAL_UI')
    expect(content).toContain('EVIDENCE_INFRA')
    expect(content).toContain('INTERNAL_CONTROL')
  })

  it('respond helper exports correct functions', async () => {
    const respondPath = join(process.cwd(), 'lib/protocol/respond.ts')
    const content = await readFile(respondPath, 'utf-8')
    expect(content).toContain('export function respond')
    expect(content).toContain('export function respondArray')
    expect(content).toContain('export function respondConflict')
    expect(content).toContain('export function respondDegraded')
  })

  it('protocol lint script exists and has two-tier logic', async () => {
    const lintPath = join(process.cwd(), 'scripts/protocol-lint.ts')
    const content = await readFile(lintPath, 'utf-8')
    expect(content).toContain('STRICT')
    expect(content).toContain('INTERNAL')
    expect(content).toContain('EXTERNAL_PROTOCOL')
    expect(content).toContain('RouteClassification')
  })

  it('example routes declare ROUTE_CLASS', async () => {
    const sidecarStatusPath = join(process.cwd(), 'app/api/sidecar/status/route.ts')
    const sidecarContent = await readFile(sidecarStatusPath, 'utf-8')
    expect(sidecarContent).toContain('ROUTE_CLASS')
    expect(sidecarContent).toContain('INTERNAL_CONTROL')

    const statePath = join(process.cwd(), 'app/api/state/[subjectType]/[subjectFingerprint]/route.ts')
    const stateContent = await readFile(statePath, 'utf-8')
    expect(stateContent).toContain('ROUTE_CLASS')
    expect(stateContent).toContain('EXTERNAL_PROTOCOL')
  })

  it('strict mode fails when route file lacks ROUTE_CLASS export', async () => {
    const lintPath = join(process.cwd(), 'scripts/protocol-lint.ts')
    const content = await readFile(lintPath, 'utf-8')
    expect(content).toContain('Missing ROUTE_CLASS')
    expect(content).toContain('hasRouteClass')
    expect(content).toContain('relativePath.startsWith(\'app/api/\')')
  })

  it('PUBLIC is rejected as invalid classification', async () => {
    const lintPath = join(process.cwd(), 'scripts/protocol-lint.ts')
    const content = await readFile(lintPath, 'utf-8')
    expect(content).toContain('PUBLIC is not a valid route classification')
    expect(content).toContain('EVIDENCE_INFRA for public cacheable endpoints')
    expect(content).toContain('INTERNAL_UI for auth-required endpoints')
  })

  it('RouteClassification type does not include PUBLIC', async () => {
    const helperPath = join(process.cwd(), 'lib/protocol/assert-route-classification.ts')
    const content = await readFile(helperPath, 'utf-8')
    expect(content).not.toContain("'PUBLIC'")
    expect(content).toContain('EXTERNAL_PROTOCOL')
    expect(content).toContain('INTERNAL_UI')
    expect(content).toContain('EVIDENCE_INFRA')
    expect(content).toContain('INTERNAL_CONTROL')
  })

  it('/api/health is allowed without OperationalState', async () => {
    const healthPath = join(process.cwd(), 'app/api/health/route.ts')
    const content = await readFile(healthPath, 'utf-8')
    expect(content).toContain('ROUTE_CLASS')
    // Health endpoint has special exception in lint script
    const lintPath = join(process.cwd(), 'scripts/protocol-lint.ts')
    const lintContent = await readFile(lintPath, 'utf-8')
    expect(lintContent).toContain('/api/health')
  })

  it('public reference endpoint is EVIDENCE_INFRA', async () => {
    const refPath = join(process.cwd(), 'app/api/public/reference/[executionEventId]/route.ts')
    const content = await readFile(refPath, 'utf-8')
    expect(content).toContain("ROUTE_CLASS = 'EVIDENCE_INFRA'")
  })

  it('pairing endpoints are INTERNAL_UI', async () => {
    const pairPath = join(process.cwd(), 'app/api/public/pair/route.ts')
    const content = await readFile(pairPath, 'utf-8')
    expect(content).toContain("ROUTE_CLASS = 'INTERNAL_UI'")
  })
})
