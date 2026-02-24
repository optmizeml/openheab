/**
 * V5.1 — Dev workspace: code changes require confirm_once unless authority granted.
 */

import { describe, it, expect } from 'vitest'
import { DEV_WORKSPACE_SUBJECT_TYPE, isDestructiveDevAction } from '@/lib/operator/dev-workspace-profile'

describe('dev-confirm-once-required', () => {
  it('dev_workspace subject type exists', () => {
    expect(DEV_WORKSPACE_SUBJECT_TYPE).toBe('dev_workspace')
  })

  it('repair_state is destructive dev action', () => {
    expect(isDestructiveDevAction('repair_state')).toBe(true)
  })

  it('update_state is not destructive', () => {
    expect(isDestructiveDevAction('update_state')).toBe(false)
  })

  it('comment_only is not destructive', () => {
    expect(isDestructiveDevAction('comment_only')).toBe(false)
  })
})
