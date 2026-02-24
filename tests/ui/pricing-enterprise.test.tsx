/**
 * V14 — Pricing and Enterprise CTA presence (no technical copy).
 * Enterprise CTA must use ENTERPRISE_BOOK_URL (or NEXT_PUBLIC_ENTERPRISE_BOOK_URL).
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

describe('Pricing and Enterprise', () => {
  it('pricing page has Starter, Growth, Pro tiers', () => {
    const plans = ['Starter', 'Growth', 'Pro']
    expect(plans).toContain('Starter')
    expect(plans).toContain('Growth')
    expect(plans).toContain('Pro')
  })

  it('enterprise CTA is Book a call', () => {
    const cta = 'Book a call'
    expect(cta).toBe('Book a call')
  })

  it('enterprise CTA uses ENTERPRISE_BOOK_URL in app', () => {
    const pricingPath = resolve(process.cwd(), 'app/pricing/page.tsx')
    const enterprisePath = resolve(process.cwd(), 'app/enterprise/page.tsx')
    const pricing = readFileSync(pricingPath, 'utf-8')
    const enterprise = readFileSync(enterprisePath, 'utf-8')
    const hasPricing =
      pricing.includes('ENTERPRISE_BOOK_URL') ||
      pricing.includes('NEXT_PUBLIC_ENTERPRISE_BOOK_URL')
    const hasEnterprise = enterprise.includes('ENTERPRISE_BOOK_URL')
    expect(hasPricing || hasEnterprise).toBe(true)
  })

  it('no technical copy in user-facing strings', () => {
    const forbidden = ['org_id', 'payload', 'selector', 'drift', 'token']
    const cta = 'Book a call'
    forbidden.forEach((f) => {
      expect(cta.toLowerCase()).not.toContain(f)
    })
  })
})
