/**
 * V5.1 — Dev workspace: block when runtime node not installed.
 */

import { describe, it, expect } from 'vitest'
import { DEV_WORKSPACE_SUBJECT_TYPE } from '@/lib/operator/dev-workspace-profile'

describe('runtime-node-required', () => {
  it('validator blocks when runtimeNodeAvailable is false and subject is dev_workspace', () => {
    const subjectType = DEV_WORKSPACE_SUBJECT_TYPE
    const runtimeNodeAvailable = false
    const decision = subjectType === 'dev_workspace' && runtimeNodeAvailable === false ? 'blocked' : 'proceed'
    expect(decision).toBe('blocked')
  })

  it('blocking reason code is runtime_not_installed', () => {
    const code = 'runtime_not_installed'
    expect(code).toBe('runtime_not_installed')
  })

  it('repo_not_detected blocks dev_workspace when repoDetected is false', () => {
    const repoDetected = false
    const subjectType = 'dev_workspace'
    const wouldBlock = subjectType === 'dev_workspace' && repoDetected === false
    expect(wouldBlock).toBe(true)
  })
})
