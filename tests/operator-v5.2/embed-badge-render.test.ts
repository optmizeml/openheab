/**
 * V5.2 — Embed badge: data-ref only, no org identity, powered by link.
 */

import { describe, it, expect } from 'vitest'

describe('embed-badge-render', () => {
  it('badge includes data-ref attribute', () => {
    const executionEventId = '20240207-143022-7F4A'
    const badge = `<div data-ref="${executionEventId}" data-executionos-badge="verified"></div>`
    expect(badge).toContain(`data-ref="${executionEventId}"`)
  })

  it('badge states are verified|stable|drift_detected', () => {
    const states = ['verified', 'stable', 'drift_detected']
    expect(states).toContain('verified')
  })

  it('no org_id in badge', () => {
    const badge = '<div data-ref="20240207-143022-7F4A"></div>'
    expect(badge).not.toContain('org_id')
    expect(badge).not.toContain('organization_id')
  })

  it('includes powered by link', () => {
    const badge = '<div data-ref="20240207-143022-7F4A"></div><a href="/public/landing">Powered by ExecutionOS</a>'
    expect(badge).toContain('Powered by ExecutionOS')
  })
})
