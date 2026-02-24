/**
 * High-risk plan (OPEN_WORLD browser, payments, irreversible) requires approval in Execute mode.
 * Uses centralized planRequiresApproval from plan-risk.
 */

import { describe, it, expect } from 'vitest'
import { planRequiresApproval } from '@/lib/executeos/plan-risk'

describe('high-risk plan requires approval', () => {
  it('assist mode always requires approval', () => {
    expect(planRequiresApproval(null, { steps: [] }, 'assist')).toBe(true)
    expect(planRequiresApproval(null, { steps: [{ title: 'Send email' } as any] }, 'assist')).toBe(true)
  })

  it('execute mode: plan with browser step requires approval', () => {
    expect(
      planRequiresApproval(null, { steps: [{ action: { type: 'browser.navigate' }, title: 'Open page' }] } as any, 'execute')
    ).toBe(true)
    expect(
      planRequiresApproval(null, { steps: [{ title: 'Fill form on website' }] } as any, 'execute')
    ).toBe(true)
  })

  it('execute mode: plan with payment step requires approval', () => {
    expect(
      planRequiresApproval(null, { steps: [{ action: { type: 'stripe.charge' }, title: 'Charge card' }] } as any, 'execute')
    ).toBe(true)
  })

  it('execute mode: safe plan does not require approval', () => {
    expect(
      planRequiresApproval(null, { steps: [{ action: { type: 'content.generate' }, title: 'Draft email' }] } as any, 'execute')
    ).toBe(false)
  })
})
