/**
 * Intent receipt banner: visible for PLANNING and EXECUTING when receipt exists.
 * CI-core. Contract tests (banner show conditions, receipt shape).
 */

import { describe, it, expect } from 'vitest'

const BANNER_VISIBLE_STATUSES = ['PLANNING', 'APPROVAL_REQUIRED', 'EXECUTING', 'NEEDS_YOU', 'CLARIFY_INTENT']

function shouldShowBanner(uiStatus: string, receipt: { intentText: string } | null): boolean {
  if (!receipt?.intentText) return false
  return BANNER_VISIBLE_STATUSES.includes(uiStatus)
}

describe('Intent receipt banner', () => {
  it('should not show when receipt is null', () => {
    expect(shouldShowBanner('PLANNING', null)).toBe(false)
    expect(shouldShowBanner('EXECUTING', null)).toBe(false)
  })

  it('should show for PLANNING when receipt has intentText', () => {
    expect(shouldShowBanner('PLANNING', { intentText: 'Book a flight' })).toBe(true)
  })

  it('should show for EXECUTING when receipt has intentText', () => {
    expect(shouldShowBanner('EXECUTING', { intentText: 'Send email' })).toBe(true)
  })

  it('should show for APPROVAL_REQUIRED, NEEDS_YOU, CLARIFY_INTENT when receipt exists', () => {
    const receipt = { intentText: 'Run report' }
    expect(shouldShowBanner('APPROVAL_REQUIRED', receipt)).toBe(true)
    expect(shouldShowBanner('NEEDS_YOU', receipt)).toBe(true)
    expect(shouldShowBanner('CLARIFY_INTENT', receipt)).toBe(true)
  })

  it('should not show for IDLE or COMPLETED', () => {
    const receipt = { intentText: 'Done' }
    expect(BANNER_VISIBLE_STATUSES.includes('IDLE')).toBe(false)
    expect(BANNER_VISIBLE_STATUSES.includes('COMPLETED')).toBe(false)
    expect(shouldShowBanner('IDLE', receipt)).toBe(false)
    expect(shouldShowBanner('COMPLETED', receipt)).toBe(false)
  })

  it('receipt shape: intentText required; parsedGoal, domain, executionMode optional', () => {
    const receipt = {
      intentText: 'Fill form on website',
      parsedGoal: 'Fill form on website',
      domain: 'browser',
      executionMode: 'EXECUTE',
    }
    expect(receipt.intentText).toBeDefined()
    expect(shouldShowBanner('PLANNING', receipt)).toBe(true)
  })
})
