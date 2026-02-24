/**
 * V12.1 — System Detection Tests
 * Tests keyword mapping, multiple systems, zero systems, deterministic output
 */

import { describe, it, expect } from 'vitest'
import { detectCategory } from '@/lib/v12_1/system-detection'

describe('V12.1 System Detection', () => {
  it('maps inbox keywords to email_system', () => {
    expect(detectCategory('clean my inbox')).toBe('email_system')
    expect(detectCategory('organize email')).toBe('email_system')
    expect(detectCategory('check unread messages')).toBe('email_system')
  })

  it('maps billing keywords to billing_system', () => {
    expect(detectCategory('fix billing')).toBe('billing_system')
    expect(detectCategory('reconcile invoice')).toBe('billing_system')
    expect(detectCategory('check payment')).toBe('billing_system')
  })

  it('maps support keywords to support_system', () => {
    expect(detectCategory('close tickets')).toBe('support_system')
    expect(detectCategory('handle support requests')).toBe('support_system')
  })

  it('maps dev keywords to dev_workspace', () => {
    expect(detectCategory('fix tests')).toBe('dev_workspace')
    expect(detectCategory('run tests')).toBe('dev_workspace')
    expect(detectCategory('build project')).toBe('dev_workspace')
  })

  it('maps deploy keywords to deploy_system', () => {
    expect(detectCategory('deploy app')).toBe('deploy_system')
    expect(detectCategory('ship to production')).toBe('deploy_system')
  })

  it('returns null for unknown keywords', () => {
    expect(detectCategory('random command')).toBe(null)
    expect(detectCategory('hello world')).toBe(null)
  })

  it('is case insensitive', () => {
    expect(detectCategory('CLEAN MY INBOX')).toBe('email_system')
    expect(detectCategory('Fix Billing')).toBe('billing_system')
  })

  it('handles partial keyword matches', () => {
    expect(detectCategory('clean inbox')).toBe('email_system')
    expect(detectCategory('fix failing tests')).toBe('dev_workspace')
  })
})
