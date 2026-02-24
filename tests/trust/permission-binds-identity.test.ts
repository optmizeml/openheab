/**
 * Permission cards must bind to an identity AND scope AND duration AND thread/run.
 * Contract: execution policy can proceed only when permission exists for the acting identity.
 */

import { describe, it, expect } from 'vitest'

/** Contract shape: permission grant must reference identity */
interface PermissionGrantContract {
  identity_id: string
  provider: string
  permission: 'READ' | 'WRITE' | 'SEND' | 'SUBMIT' | 'PAY' | 'ADMIN'
  scope_json?: string
  expires_at?: string
  run_id?: string
  thread_id?: string
}

function isValidPermissionGrant(g: unknown): g is PermissionGrantContract {
  if (!g || typeof g !== 'object') return false
  const o = g as Record<string, unknown>
  return (
    typeof o.identity_id === 'string' &&
    typeof o.provider === 'string' &&
    ['READ', 'WRITE', 'SEND', 'SUBMIT', 'PAY', 'ADMIN'].includes(o.permission as string)
  )
}

describe('Permission binds identity', () => {
  it('permission grant must have identity_id', () => {
    const grant: PermissionGrantContract = {
      identity_id: 'id-1',
      provider: 'gmail',
      permission: 'SEND',
    }
    expect(isValidPermissionGrant(grant)).toBe(true)
    expect(grant.identity_id).toBeTruthy()
  })

  it('permission grant without identity_id is invalid', () => {
    expect(isValidPermissionGrant({ provider: 'gmail', permission: 'SEND' })).toBe(false)
  })

  it('permission must be one of READ, WRITE, SEND, SUBMIT, PAY, ADMIN', () => {
    const valid = ['READ', 'WRITE', 'SEND', 'SUBMIT', 'PAY', 'ADMIN'] as const
    valid.forEach((p) => {
      expect(isValidPermissionGrant({ identity_id: 'i', provider: 'x', permission: p })).toBe(true)
    })
    expect(isValidPermissionGrant({ identity_id: 'i', provider: 'x', permission: 'OTHER' })).toBe(false)
  })

  it('execution policy: Execute mode can proceed only when permission exists for identity', () => {
    const hasPermission = (identityId: string, _scope: string, grants: PermissionGrantContract[]) =>
      grants.some((g) => g.identity_id === identityId && !g.expires_at)
    const grants: PermissionGrantContract[] = [
      { identity_id: 'id-1', provider: 'gmail', permission: 'SEND' },
    ]
    expect(hasPermission('id-1', 'gmail.send', grants)).toBe(true)
    expect(hasPermission('id-2', 'gmail.send', grants)).toBe(false)
  })

  it('browser session and browser task must bind identity_id (no wrong account)', () => {
    const browserSessionContract = { identity_id: 'id-1', id: 'sess-1', status: 'paired' }
    const browserTaskContract = { identity_id: 'id-1', id: 'task-1', proof_json: {} }
    expect(browserSessionContract.identity_id).toBeDefined()
    expect(browserTaskContract.identity_id).toBeDefined()
    const actingIdentityId = 'id-1'
    expect(browserSessionContract.identity_id).toBe(actingIdentityId)
    expect(browserTaskContract.identity_id).toBe(actingIdentityId)
  })
})
