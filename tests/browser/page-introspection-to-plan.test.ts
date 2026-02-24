/**
 * Page introspection → plan: when introspection is provided, plan uses selectors
 * derived from introspection, not placeholders.
 */

import { describe, it, expect } from 'vitest'
import { buildBrowserPlan } from '@/lib/browser/plan/browser-plan'
import type { PageIntrospection } from '@/lib/browser/plan/page-introspection'

describe('Page introspection to plan', () => {
  it('with login introspection, plan includes selectors from introspection', () => {
    const introspection: PageIntrospection = {
      url: 'https://example.com/login',
      title: 'Sign in',
      loginIndicators: {
        hasEmailField: true,
        hasPasswordField: true,
        emailSelector: '#email',
        passwordSelector: '#password',
        submitSelector: 'button[type="submit"]',
      },
    }
    const steps = buildBrowserPlan('Log in to my account', { introspection })
    const types = steps.map((s) => s.type)
    expect(types).toContain('navigate')
    expect(types).toContain('type')
    expect(types).toContain('click')
    const navStep = steps.find((s) => s.type === 'navigate')
    expect(navStep?.url).toBe('https://example.com/login')
    const typeSteps = steps.filter((s) => s.type === 'type')
    expect(typeSteps.length).toBeGreaterThanOrEqual(2)
    expect(typeSteps[0].selector).toEqual({ css: '#email' })
    expect(typeSteps[1].selector).toEqual({ css: '#password' })
    const clickStep = steps.find((s) => s.type === 'click')
    expect(clickStep?.selector).toEqual({ css: 'button[type="submit"]' })
  })

  it('with form introspection, plan includes form field selectors and submit button', () => {
    const introspection: PageIntrospection = {
      url: 'https://example.com/apply',
      forms: [
        {
          fields: [
            { name: 'fullName', type: 'text', selector: 'input[name="name"]' },
            { name: 'email', type: 'email', selector: 'input[name="email"]' },
          ],
          submitButton: { text: 'Submit', selector: 'button.primary', role: 'button' },
        },
      ],
    }
    const steps = buildBrowserPlan('Fill out the application form', { introspection })
    const fillStep = steps.find((s) => s.type === 'fill')
    expect(fillStep).toBeDefined()
    expect(fillStep?.value && typeof fillStep.value === 'object').toBe(true)
    const clickStep = steps.find((s) => s.type === 'click')
    expect(clickStep?.selector).toEqual({ css: 'button.primary' })
  })

  it('without introspection, plan uses heuristic selectors and marks humanTakeover for low confidence', () => {
    const steps = buildBrowserPlan('Log in to my account', {})
    expect(steps.length).toBeGreaterThanOrEqual(3)
    const navStep = steps.find((s) => s.type === 'navigate')
    expect(navStep?.url).toBeDefined()
    const typeSteps = steps.filter((s) => s.type === 'type')
    expect(typeSteps.length).toBeGreaterThanOrEqual(2)
    expect(typeSteps[0].selector).toHaveProperty('placeholder')
    expect(typeSteps.some((s) => s.humanTakeover === true)).toBe(true)
  })

  it('always ends with screenshot for proof', () => {
    const introspection: PageIntrospection = {
      url: 'https://example.com',
      forms: [{ fields: [], submitButton: { text: 'Submit', selector: 'button' } }],
    }
    const steps = buildBrowserPlan('Fill form', { introspection })
    const lastTypes = steps.slice(-3).map((s) => s.type)
    expect(lastTypes).toContain('screenshot')
  })
})
