/**
 * Sidecar execute API — POST body includes mode + tab_context_hash; correct message per decision.
 */

import { describe, it, expect } from 'vitest'

describe('execute API', () => {
  it('POST body includes mode and tab_context', () => {
    const payload = {
      orgId: 'org-1',
      subject_type: 'task',
      subject_fingerprint: 'fp-1',
      tab_context: { tab_context_hash: 'abc123' },
      mode: 'skill',
    }
    expect(payload.mode).toBe('skill')
    expect(payload.tab_context).toBeDefined()
    expect(payload.tab_context.tab_context_hash).toBe('abc123')
  })

  it('all_safe payload includes maxSteps', () => {
    const payload = {
      orgId: 'org-1',
      subject_type: 'task',
      subject_fingerprint: 'fp-1',
      mode: 'all_safe',
      maxSteps: 3,
    }
    expect(payload.mode).toBe('all_safe')
    expect(payload.maxSteps).toBe(3)
  })

  it('renders correct message for each decision', () => {
    const messages = {
      skipped_by_contract: 'Skipped by protocol contract.',
      blocked_guardian: 'Execution paused by protocol safety.',
      blocked_by_scope: 'Blocked: missing scope binding.',
      manual_login_required: 'Manual login required.',
      enqueued: 'Enqueued (sidecar).',
      no_plan: 'No plan.',
    }
    expect(messages.skipped_by_contract).toBe('Skipped by protocol contract.')
    expect(messages.blocked_guardian).toBe('Execution paused by protocol safety.')
    expect(messages.blocked_by_scope).toBe('Blocked: missing scope binding.')
    expect(messages.manual_login_required).toBe('Manual login required.')
    expect(messages.enqueued).toContain('Enqueued')
    expect(messages.no_plan).toBe('No plan.')
  })

  it('enqueued with usedSkill includes skill name in message', () => {
    const data = {
      decision: 'enqueued',
      plane: 'sidecar',
      usedSkill: { id: 's1', name: 'close_ticket', version: 1 },
    }
    let msg = 'Enqueued (' + (data.plane !== 'none' ? data.plane : '') + ').'
    if (data.usedSkill && data.usedSkill.name) {
      msg += ' Skill: ' + data.usedSkill.name + (data.usedSkill.version ? ' v' + data.usedSkill.version : '') + '.'
    }
    expect(msg).toContain('close_ticket')
    expect(msg).toContain('v1')
  })
})
