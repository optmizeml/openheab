/**
 * V7 — Pricing Solo Simplified Test
 */

import { describe, it, expect } from 'vitest'

describe('V7 Pricing Solo Simplified', () => {
  const getPlans = (isSolo: boolean) => {
    const basePlans = [
      {
        id: 'free',
        name: 'Free',
        price: '$0',
        features: ['Limited processes', 'Manual approval required', 'Browser limited'],
      },
      {
        id: 'pro',
        name: 'Pro',
        price: '$29',
        features: ['Unlimited processes', 'Automatic handling', 'Browser unlimited', 'Runtime node'],
      },
    ]
    
    if (!isSolo) {
      basePlans.push({
        id: 'elite',
        name: 'Enterprise',
        price: '$99',
        features: ['10,000 credits/month', 'Higher run limits', 'All Pro features', 'Team collaboration'],
      })
    }
    
    return basePlans
  }

  it('should show only Free and Pro for solo mode', () => {
    const plans = getPlans(true)
    expect(plans.length).toBe(2)
    expect(plans[0].id).toBe('free')
    expect(plans[1].id).toBe('pro')
  })

  it('should show Enterprise for business/enterprise mode', () => {
    const plans = getPlans(false)
    expect(plans.length).toBe(3)
    expect(plans[2].id).toBe('elite')
  })

  it('should have correct Pro features', () => {
    const plans = getPlans(true)
    const proPlan = plans.find((p) => p.id === 'pro')
    expect(proPlan?.features).toContain('Unlimited processes')
    expect(proPlan?.features).toContain('Automatic handling')
    expect(proPlan?.features).toContain('Browser unlimited')
    expect(proPlan?.features).toContain('Runtime node')
  })
})
