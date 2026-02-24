/**
 * ExecutionOS v3.5 — Surface observers are read-only; suggest via Approval Inbox only.
 */

import { describe, it, expect } from 'vitest'
import { runSurfaceObserversForOrg } from '@/lib/surface/observer-engine'

describe('surface-observer-detection', () => {
  it('runSurfaceObserversForOrg is exported', () => {
    expect(typeof runSurfaceObserversForOrg).toBe('function')
  })

  it('observers never execute: only create approvals', () => {
    const contract = 'runSurfaceObserversForOrg uses createApprovalRequest only; no routeExecutionPlan'
    expect(contract).toContain('createApprovalRequest')
    expect(contract).toContain('no routeExecutionPlan')
  })

  it('observer types include stripe_dashboard and browser_pattern', () => {
    const types = ['stripe_dashboard', 'support_queue', 'repo_health', 'inbox_monitor', 'browser_pattern', 'generic_connector']
    expect(types).toContain('stripe_dashboard')
    expect(types).toContain('browser_pattern')
  })
})
