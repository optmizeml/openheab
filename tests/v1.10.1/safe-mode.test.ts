/**
 * Tests for Safe Mode Enforcement (v1.10.1)
 * 
 * Tests safe mode blocking of destructive actions.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  isSafeModeEnabled,
  isDestructiveAction,
  isActionAllowedInSafeMode,
} from '@/lib/execution/safe-mode'

describe('Safe Mode Enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete process.env.EXECUTION_SAFE_MODE
  })

  it('returns false when safe mode is not enabled', () => {
    delete process.env.EXECUTION_SAFE_MODE
    expect(isSafeModeEnabled()).toBe(false)
  })

  it('returns true when safe mode is enabled', () => {
    process.env.EXECUTION_SAFE_MODE = '1'
    expect(isSafeModeEnabled()).toBe(true)
  })

  it('identifies destructive actions', () => {
    expect(isDestructiveAction('delete_record')).toBe(true)
    expect(isDestructiveAction('payment_process')).toBe(true)
    expect(isDestructiveAction('transfer_funds')).toBe(true)
    expect(isDestructiveAction('cancel_subscription')).toBe(true)
    expect(isDestructiveAction('revoke_access')).toBe(true)
    expect(isDestructiveAction('irreversible_action')).toBe(true)
    expect(isDestructiveAction('read_email')).toBe(false)
    expect(isDestructiveAction('list_records')).toBe(false)
    expect(isDestructiveAction('send_email')).toBe(false) // Not in destructive list
  })

  it('blocks destructive actions when safe mode is enabled', () => {
    process.env.EXECUTION_SAFE_MODE = '1'
    expect(isActionAllowedInSafeMode('delete_record')).toBe(false)
    expect(isActionAllowedInSafeMode('payment_process')).toBe(false)
    expect(isActionAllowedInSafeMode('transfer_funds')).toBe(false)
  })

  it('allows non-destructive actions when safe mode is enabled', () => {
    process.env.EXECUTION_SAFE_MODE = '1'
    expect(isActionAllowedInSafeMode('read_email')).toBe(true)
    expect(isActionAllowedInSafeMode('list_records')).toBe(true)
    expect(isActionAllowedInSafeMode('get_record')).toBe(true)
  })

  it('allows all actions when safe mode is disabled', () => {
    delete process.env.EXECUTION_SAFE_MODE
    expect(isActionAllowedInSafeMode('send_email')).toBe(true)
    expect(isActionAllowedInSafeMode('read_email')).toBe(true)
  })
})
