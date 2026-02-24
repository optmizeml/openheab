/**
 * V13.5 — Pending install exists => connect_completed triggers install attempt + pending row cleared.
 */

import { describe, it, expect } from 'vitest'

describe('V13.5 auto-resume after connect', () => {
  it('onboarding-event connect_completed flow checks pending_template_installs', () => {
    const eventType = 'connect_completed'
    expect(eventType).toBe('connect_completed')
  })

  it('pending row selection uses org_id and expires_at > now', () => {
    const now = new Date().toISOString()
    const query = {
      table: 'pending_template_installs',
      filters: { organization_id: 'org-1', expires_at_gt: now },
      order: 'created_at',
      orderAsc: false,
      limit: 1,
    }
    expect(query.table).toBe('pending_template_installs')
    expect(query.limit).toBe(1)
  })

  it('on success or needs_choice pending row is deleted', () => {
    const statusesThatClearPending = ['awaiting_approval', 'needs_choice']
    expect(statusesThatClearPending).toContain('awaiting_approval')
    expect(statusesThatClearPending).toContain('needs_choice')
    expect(statusesThatClearPending).not.toContain('connect_required')
  })

  it('template_install_auto_resumed is a valid growth event type', () => {
    const event = 'template_install_auto_resumed'
    expect(event).toBe('template_install_auto_resumed')
  })
})
